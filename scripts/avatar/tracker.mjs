// Avatar Studio tracker: MediaPipe Face, Pose and Hand Landmarkers on one webcam, all local (models and WebAssembly are
// bundled in assets/vendor/mediapipe -- nothing is sent anywhere, no fees). GPU first, CPU if the GPU path fails.
const VENDOR = new URL('../../assets/vendor/mediapipe/', import.meta.url).href;

export async function createTracker({ delegate = 'GPU', face = true, pose = true, hands = true, poseModel = 'pose_landmarker_lite' } = {}) {
  const mp = await import(VENDOR + 'vision_bundle.mjs');
  const files = await mp.FilesetResolver.forVisionTasks(VENDOR + 'wasm');
  const make = async (Kind, model, options, d) => Kind.createFromOptions(files, { baseOptions: { modelAssetPath: VENDOR + 'models/' + model + '.task', delegate: d }, runningMode: 'VIDEO', ...options });
  const build = async d => ({
    face: face ? await make(mp.FaceLandmarker, 'face_landmarker', { numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true }, d) : null,
    pose: pose ? await make(mp.PoseLandmarker, poseModel, { numPoses: 1 }, d) : null,
    hands: hands ? await make(mp.HandLandmarker, 'hand_landmarker', { numHands: 2 }, d) : null,
  });
  let used = delegate, t;
  try { t = await build(delegate); }
  catch (e) { if (delegate === 'CPU') throw e; used = 'CPU'; t = await build('CPU'); }
  let lastTs = 0;
  return {
    delegate: used,
    // One video frame -> { face, pose, hands, ms }. ts must increase frame to frame.
    detect(video, ts) {
      ts = Math.max(ts, lastTs + 1); lastTs = ts;
      const ms = {}, out = { face: null, pose: null, hands: [], ms };
      let a = performance.now();
      if (t.face) {
        const r = t.face.detectForVideo(video, ts);
        if (r.faceLandmarks?.length) {
          const bs = {};
          for (const c of r.faceBlendshapes?.[0]?.categories || []) bs[c.categoryName] = c.score;
          out.face = { matrix: r.facialTransformationMatrixes?.[0]?.data || null, blendshapes: bs, image: r.faceLandmarks[0] };
        }
        ms.face = performance.now() - a; a = performance.now();
      }
      if (t.pose) {
        const r = t.pose.detectForVideo(video, ts);
        if (r.worldLandmarks?.length) {
          const image = r.landmarks[0];
          out.pose = { world: r.worldLandmarks[0].map((p, i) => ({ x: p.x, y: p.y, z: p.z, visibility: image[i]?.visibility ?? p.visibility ?? 1 })), image };
        }
        ms.pose = performance.now() - a; a = performance.now();
      }
      if (t.hands) {
        const r = t.hands.detectForVideo(video, ts);
        out.hands = (r.landmarks || []).map((image, i) => ({ image, world: r.worldLandmarks?.[i] || null, label: r.handedness?.[i]?.[0]?.categoryName || '' })).filter(h => h.world);
        ms.hands = performance.now() - a;
      }
      return out;
    },
    close() { for (const x of Object.values(t)) x?.close?.(); },
  };
}

// "What I'm holding": a small object detector (EfficientDet-Lite0, COCO labels, bundled) run a few times a second.
// detect(video, ts) -> [{ box:{x,y,w,h} as 0-1 of the picture, label, score }].
export async function createObjectDetector({ delegate = 'GPU' } = {}) {
  const mp = await import(VENDOR + 'vision_bundle.mjs');
  const files = await mp.FilesetResolver.forVisionTasks(VENDOR + 'wasm');
  const make = d => mp.ObjectDetector.createFromOptions(files, { baseOptions: { modelAssetPath: VENDOR + 'models/efficientdet_lite0.tflite', delegate: d }, runningMode: 'VIDEO', scoreThreshold: 0.2, maxResults: 6 });
  let det;
  try { det = await make(delegate); } catch (e) { if (delegate === 'CPU') throw e; det = await make('CPU'); }
  let lastTs = 0;
  return {
    detect(video, ts) {
      ts = Math.max(ts, lastTs + 1); lastTs = ts;
      const W = video.videoWidth || 1, H = video.videoHeight || 1;
      const r = det.detectForVideo(video, ts);
      return (r.detections || []).map(d => {
        const b = d.boundingBox || {}, c = d.categories?.[0] || {};
        return { box: { x: (b.originX || 0) / W, y: (b.originY || 0) / H, w: (b.width || 0) / W, h: (b.height || 0) / H }, label: c.categoryName || '', score: c.score || 0 };
      });
    },
    close() { det.close?.(); },
  };
}
