import assert from 'node:assert/strict';
import test from 'node:test';
import epubCore from 'epubjs/lib/utils/core.js';
import { deleteApp, initializeApp } from 'firebase/app';
import { getFirestore, terminate } from 'firebase/firestore';

test('EPUB XML fallback parses package metadata with the patched parser', () => {
  const document = epubCore.parse(
    '<package><metadata><title>Test book</title></metadata></package>',
    'application/xml',
    true,
  );

  assert.equal(document.getElementsByTagName('title')[0].textContent, 'Test book');
});

test('Firebase Firestore initializes with the patched gRPC dependency', async () => {
  const app = initializeApp(
    { projectId: 'dependency-compatibility-test', apiKey: 'test', appId: 'test' },
    'dependency-compatibility-test',
  );
  const firestore = getFirestore(app);
  try {
    assert.equal(firestore.app, app);
  } finally {
    await terminate(firestore);
    await deleteApp(app);
  }
});
