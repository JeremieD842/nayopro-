import assert from 'node:assert/strict';
import {
  ClassifiedUploadError,
  classifyStorageUploadError,
  EXPECTED_STORAGE_BUCKET,
  MAX_PHOTO_BYTES,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_DURATION_SECONDS,
  preparePhotoForUpload,
  runResumableChunkedHttpUpload,
  runResumableUploadWithRetry,
  STORAGE_BILLBOARD_FOLDER,
  UPLOAD_FAILED_CONNECTION_MESSAGE,
  UploadCancelledError,
  validatePhotoFile,
  validateVideoFile,
  type ResumableUploadSnapshotLike,
  type ResumableUploadTaskLike,
} from './mediaUpload.ts';

function makeMockFile(name: string, sizeBytes: number, type: string): File {
  // Crée un File synthétique léger dont la taille déclarée est exactement sizeBytes
  const blob = new Blob([new Uint8Array(64)], { type });
  const file = new File([blob], name, { type, lastModified: Date.now() });
  Object.defineProperty(file, 'size', { value: sizeBytes });
  return file;
}

async function runTests(): Promise<void> {
  // 1. Test obligatoire : Photo de 25 Mo (JPG/PNG/WEBP) acceptée et compressée (> 10 Mo)
  const photo25Mo = makeMockFile('chantier_25mo.jpg', 25 * 1024 * 1024, 'image/jpeg');
  const photoCheck25 = validatePhotoFile(photo25Mo);
  assert.equal(photoCheck25.ok, true, 'La photo de 25 Mo doit être acceptée (max 30 Mo)');

  let compressorCalled = false;
  const prepared25 = await preparePhotoForUpload(photo25Mo, async (f) => {
    compressorCalled = true;
    return makeMockFile('chantier_25mo_opt.jpg', 2 * 1024 * 1024, f.type || 'image/jpeg');
  });
  assert.equal(compressorCalled, true, 'Une photo > 10 Mo doit être compressée');
  assert.equal(prepared25.wasCompressed, true);
  assert.ok(prepared25.finalBytes < photo25Mo.size);

  // Format WEBP également accepté jusqu'à 30 Mo
  const photoWebp = makeMockFile('affiche.webp', 12 * 1024 * 1024, 'image/webp');
  assert.equal(validatePhotoFile(photoWebp).ok, true);

  // 2. Photo <= 10 Mo : pas de compression (qualité originale conservée)
  const photo8Mo = makeMockFile('portrait_8mo.png', 8 * 1024 * 1024, 'image/png');
  let smallCompressorCalled = false;
  const prepared8 = await preparePhotoForUpload(photo8Mo, async (f) => {
    smallCompressorCalled = true;
    return f;
  });
  assert.equal(smallCompressorCalled, false, 'Une photo <= 10 Mo ne doit PAS être compressée');
  assert.equal(prepared8.wasCompressed, false);
  assert.equal(prepared8.finalBytes, 8 * 1024 * 1024);

  // 3. Photo > 30 Mo refusée
  const photo31Mo = makeMockFile('trop_gros.jpg', MAX_PHOTO_BYTES + 1024, 'image/jpeg');
  assert.equal(validatePhotoFile(photo31Mo).ok, false);

  // 4. Test obligatoire : Vidéo de 120 Mo et 1 min 50 sec (110 secondes) acceptée
  const video120Mo = makeMockFile('spot_120mo.mp4', 120 * 1024 * 1024, 'video/mp4');
  const videoCheck = validateVideoFile(video120Mo, 110);
  assert.equal(videoCheck.ok, true, 'Une vidéo de 120 Mo et 110s doit être acceptée (max 150 Mo / 120s)');

  // Formats MOV et WEBM acceptés
  assert.equal(validateVideoFile(makeMockFile('clip.mov', 40 * 1024 * 1024, ''), 90).ok, true);
  assert.equal(validateVideoFile(makeMockFile('clip.webm', 40 * 1024 * 1024, 'video/webm'), 120).ok, true);

  // Vidéo > 150 Mo ou > 120 secondes refusée
  assert.equal(validateVideoFile(makeMockFile('heavy.mp4', MAX_VIDEO_BYTES + 1024, 'video/mp4'), 60).ok, false);
  assert.equal(
    validateVideoFile(makeMockFile('long.mp4', 50 * 1024 * 1024, 'video/mp4'), MAX_VIDEO_DURATION_SECONDS + 1).ok,
    false
  );

  // 5. Test progression temps réel 5% -> 20% -> 50% -> 80% -> 100% + reprise auto si "paused" (4G)
  const observedPcts: number[] = [];
  let resumedCalled = false;
  const uploadedUrl = await runResumableUploadWithRetry({
    createTask: (): ResumableUploadTaskLike<{ ref: string }> => {
      return {
        snapshot: { ref: 'panneau_publicitaire/spot_120mo.mp4' },
        resume: () => {
          resumedCalled = true;
          return true;
        },
        cancel: () => true,
        on: (_ev, next, _err, complete) => {
          const steps: ResumableUploadSnapshotLike[] = [
            { bytesTransferred: 6 * 1024 * 1024, totalBytes: 120 * 1024 * 1024, state: 'running' }, // 5%
            { bytesTransferred: 24 * 1024 * 1024, totalBytes: 120 * 1024 * 1024, state: 'paused' }, // 20% paused -> resume!
            { bytesTransferred: 60 * 1024 * 1024, totalBytes: 120 * 1024 * 1024, state: 'running' }, // 50%
            { bytesTransferred: 96 * 1024 * 1024, totalBytes: 120 * 1024 * 1024, state: 'running' }, // 80%
          ];
          steps.forEach((s, i) => setTimeout(() => next(s), (i + 1) * 5));
          setTimeout(() => complete(), 30);
          return () => {};
        },
      };
    },
    resolveUrl: async () => 'https://firebasestorage.googleapis.com/v0/b/test/o/spot_120mo.mp4',
    onProgress: (pct) => observedPcts.push(pct),
    retryDelayMs: 5,
  });

  assert.equal(resumedCalled, true, 'Doit appeler resume() automatiquement si la 4G met en pause');
  assert.deepEqual(observedPcts, [5, 20, 50, 80, 100]);
  assert.ok(uploadedUrl.startsWith('https://'));

  // 6. Test 3 réessais automatiques après coupures réseau puis succès au 3e essai
  let attempts = 0;
  const urlAfterRetry = await runResumableUploadWithRetry({
    createTask: () => {
      attempts += 1;
      const curAttempt = attempts;
      return {
        snapshot: { ref: 'ok' },
        cancel: () => true,
        on: (_ev, next, errCb, complete) => {
          setTimeout(() => {
            if (curAttempt < 3) {
              next({ bytesTransferred: 10, totalBytes: 100, state: 'running' });
              errCb(new Error('4G dropped'));
            } else {
              next({ bytesTransferred: 90, totalBytes: 100, state: 'running' });
              complete();
            }
          }, 5);
          return () => {};
        },
      };
    },
    resolveUrl: async () => 'https://firebasestorage.googleapis.com/v0/b/test/o/ok.jpg',
    retryDelayMs: 5,
  });
  assert.equal(attempts, 3);
  assert.ok(urlAfterRetry.startsWith('https://'));

  // 7. Test échec réseau réel après 3 essais -> message connexion exact demandé
  let failedAttempts = 0;
  await assert.rejects(
    () =>
      runResumableUploadWithRetry({
        createTask: () => {
          failedAttempts += 1;
          return {
            snapshot: { ref: 'fail' },
            cancel: () => true,
            on: (_ev, _next, errCb) => {
              setTimeout(() => errCb(new Error('Network offline')), 5);
              return () => {};
            },
          };
        },
        resolveUrl: async () => 'https://example.com/nope',
        retryDelayMs: 5,
      }),
    (err: unknown) => err instanceof Error && err.message === UPLOAD_FAILED_CONNECTION_MESSAGE
  );
  assert.equal(failedAttempts, 3);

  // 8. Test annulation via [ ANNULER L'UPLOAD ]
  const abortCtrl = new AbortController();
  let taskCancelled = false;
  setTimeout(() => abortCtrl.abort(), 12);
  await assert.rejects(
    () =>
      runResumableUploadWithRetry({
        signal: abortCtrl.signal,
        createTask: () => ({
          snapshot: { ref: 'cancel' },
          cancel: () => {
            taskCancelled = true;
            return true;
          },
          on: (_ev, next) => {
            const t = setTimeout(
              () => next({ bytesTransferred: 15, totalBytes: 100, state: 'running' }),
              5
            );
            return () => clearTimeout(t);
          },
        }),
        resolveUrl: async () => 'https://example.com/cancelled',
        retryDelayMs: 5,
      }),
    (err: unknown) => err instanceof UploadCancelledError
  );
  assert.equal(taskCancelled, true, 'Annuler doit stopper immédiatement la tâche Firebase');

  // 9. Test classification stricte [AUTH / PERMISSION / BUCKET] : ne JAMAIS masquer en "Vérifie ta connexion"
  const permErr = classifyStorageUploadError({ code: 'storage/unauthorized', message: 'User not authorized' });
  assert.equal(permErr.category, 'PERMISSION');
  assert.equal(permErr.isRetriable, false);
  assert.equal(permErr.shouldFallbackToStarter, true);
  assert.ok(permErr.message.includes('Erreur Firebase Storage : [PERMISSION]'));
  assert.ok(!permErr.message.includes('Vérifie ta connexion'));

  const bucketErr = classifyStorageUploadError({ code: 'storage/bucket-not-found', message: 'Bucket missing' });
  assert.equal(bucketErr.category, 'BUCKET');
  assert.equal(bucketErr.isRetriable, false);
  assert.equal(bucketErr.shouldFallbackToStarter, true);
  assert.ok(bucketErr.message.includes('Erreur Firebase Storage : [BUCKET]'));
  assert.ok(bucketErr.message.includes(EXPECTED_STORAGE_BUCKET));
  assert.ok(bucketErr.message.includes(STORAGE_BILLBOARD_FOLDER));

  const authErr = classifyStorageUploadError({ code: 'storage/unauthenticated', message: 'Login required' });
  assert.equal(authErr.category, 'AUTH');
  assert.equal(authErr.isRetriable, false);
  assert.equal(authErr.shouldFallbackToStarter, false);
  assert.ok(authErr.message.includes('Erreur Firebase Storage : [AUTH]'));

  // Erreur [PERMISSION] dans runResumableUploadWithRetry doit stopper au 1er essai (pas 3 retries réseau)
  let permAttempts = 0;
  await assert.rejects(
    () =>
      runResumableUploadWithRetry({
        createTask: () => {
          permAttempts += 1;
          return {
            snapshot: { ref: 'perm' },
            cancel: () => true,
            on: (_ev, _next, errCb) => {
              setTimeout(() => errCb(Object.assign(new Error('403 Forbidden'), { code: 'storage/unauthorized' })), 5);
              return () => {};
            },
          };
        },
        resolveUrl: async () => 'https://example.com/perm',
        retryDelayMs: 5,
      }),
    (err: unknown) => err instanceof ClassifiedUploadError && err.category === 'PERMISSION'
  );
  assert.equal(permAttempts, 1, 'Erreur [PERMISSION] doit stopper dès le 1er essai pour basculer vers Starter');

  // 10. TEST OBLIGATOIRE : Upload d'une photo de 2 Mo via fallback Starter resumable (0% -> 100%, zéro erreur rouge)
  const real2MbBytes = new Uint8Array(2 * 1024 * 1024);
  const photo2Mo = new File([real2MbBytes], 'promo_2mo.jpg', { type: 'image/jpeg' });
  const prepared2Mo = await preparePhotoForUpload(photo2Mo);
  assert.equal(prepared2Mo.wasCompressed, false, 'Une photo de 2 Mo ne doit pas être compressée');
  assert.equal(prepared2Mo.finalBytes, 2 * 1024 * 1024);

  const assembledChunks: Buffer[] = [];
  const chunkPcts: number[] = [];
  let simulatedChunkFlake = true;
  const starterPhotoUrl = await runResumableChunkedHttpUpload({
    file: prepared2Mo.file,
    fileName: prepared2Mo.file.name,
    mimeType: 'image/jpeg',
    kind: 'PHOTO',
    retryDelayMs: 5,
    initUpload: async () => ({ uploadId: 'starter-2mo-test', chunkSizeHint: 512 * 1024 }),
    sendChunk: async ({ offset, chunk }) => {
      if (offset === 512 * 1024 && simulatedChunkFlake) {
        simulatedChunkFlake = false;
        throw new Error('Failed to fetch');
      }
      const buf = Buffer.from(await chunk.arrayBuffer());
      assembledChunks.push(buf);
    },
    completeUpload: async () => ({
      url: 'https://ais-dev-test.run.app/media/panneau_publicitaire/promo_2mo.jpg',
      relativeUrl: '/media/panneau_publicitaire/promo_2mo.jpg',
    }),
    onProgress: (pct) => chunkPcts.push(pct),
  });

  const totalReassembled = Buffer.concat(assembledChunks).length;
  assert.equal(totalReassembled, 2 * 1024 * 1024, 'La photo 2 Mo complète doit être reconstituée');
  assert.deepEqual(chunkPcts, [25, 50, 75, 99, 100], 'Progression exacte 25% -> 50% -> 75% -> 99% -> 100%');
  assert.equal(starterPhotoUrl, 'https://ais-dev-test.run.app/media/panneau_publicitaire/promo_2mo.jpg');

  // 11. Test annulation sur fallback chunked Starter [ ANNULER L'UPLOAD ]
  const chunkAbortCtrl = new AbortController();
  let starterAbortedId = '';
  await assert.rejects(
    () =>
      runResumableChunkedHttpUpload({
        file: prepared2Mo.file,
        fileName: 'cancel_2mo.jpg',
        mimeType: 'image/jpeg',
        kind: 'PHOTO',
        signal: chunkAbortCtrl.signal,
        initUpload: async () => ({ uploadId: 'starter-cancel-id', chunkSizeHint: 512 * 1024 }),
        sendChunk: async ({ offset }) => {
          if (offset >= 512 * 1024) {
            chunkAbortCtrl.abort();
          }
        },
        completeUpload: async () => ({ url: '/media/panneau_publicitaire/never.jpg' }),
        abortUpload: async (id) => {
          starterAbortedId = id;
        },
      }),
    (err: unknown) => err instanceof UploadCancelledError
  );
  assert.equal(starterAbortedId, 'starter-cancel-id');

  console.log('ALL MEDIA UPLOAD + 2 MO PHOTO STARTER + ERROR CLASSIFICATION TESTS PASSED');
}

void runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
