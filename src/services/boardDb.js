import { openDB } from 'idb';

const DB_NAME = 'taskflow-board-v12';
const DB_VERSION = 1;

const database = openDB(DB_NAME, DB_VERSION, {
  upgrade(db) {
    if (!db.objectStoreNames.contains('snapshots')) {
      db.createObjectStore('snapshots', {
        keyPath: 'owner',
      });
    }

    if (!db.objectStoreNames.contains('outbox')) {
      const store = db.createObjectStore('outbox', {
        keyPath: ['owner', 'taskId'],
      });

      store.createIndex('byOwner', 'owner');
    }
  },
});

export async function readBoard(owner) {
  const db = await database;

  const tx = db.transaction(
    ['snapshots', 'outbox'],
    'readonly'
  );

  const [snapshot, pending] = await Promise.all([
    tx.objectStore('snapshots').get(owner),
    tx.objectStore('outbox')
      .index('byOwner')
      .getAll(owner),
  ]);

  await tx.done;

  return {
    cards: snapshot?.cards ?? [],
    pending,
  };
}

export async function enqueue(owner, card, status) {
  const db = await database;

  const edit = {
    owner,
    taskId: card.id,
    title: card.title,
    status,
    version: card.status_version,
    key: crypto.randomUUID(),
    issue: null,
    createdAt: Date.now(),
  };

  try {
    await db.add('outbox', edit);
  } catch (error) {
    if (error.name === 'ConstraintError') {
      throw new Error(
        'Попередня зміна ще очікує синхронізації.'
      );
    }

    throw error;
  }

  return edit;
}

export async function settle(owner, decisions, cards) {
  const db = await database;

  const tx = db.transaction(
    ['snapshots', 'outbox'],
    'readwrite'
  );

  const snapshots = tx.objectStore('snapshots');
  const outbox = tx.objectStore('outbox');

  await snapshots.put({
    owner,
    cards,
  });

  for (const { edit, issue, issueStatus } of decisions) {
    const id = [owner, edit.taskId];
    const current = await outbox.get(id);

    if (!current || current.key !== edit.key) {
      continue;
    }

    if (issue) {
      await outbox.put({
        ...current,
        issue,
        issueStatus,
      });
    } else {
      await outbox.delete(id);
    }
  }

  await tx.done;
}

export async function acceptServer(owner, edit) {
  const db = await database;

  const tx = db.transaction('outbox', 'readwrite');
  const store = tx.objectStore('outbox');

  const id = [owner, edit.taskId];
  const current = await store.get(id);

  if (
    current &&
    current.key === edit.key &&
    current.issue
  ) {
    await store.delete(id);
  }

  await tx.done;
}
