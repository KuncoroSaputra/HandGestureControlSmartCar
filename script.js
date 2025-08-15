import {
  HandLandmarker,
  FilesetResolver,
  DrawingUtils,
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest";

document.getElementById('startBtn').addEventListener('click', startVideoAndPrediction);
document.getElementById('stopBtn').addEventListener('click', stopVideoAndPrediction);

const ipAddress = "172.20.10.2"; // Set your mobile robot's IP address here

const smallPlace = document.getElementById('camera-placeholder-small');
const videoSection = document.getElementById('video-section');
const webcam = document.getElementById('webcam');
const canvas = document.getElementById('output');
const resultDiv = document.getElementById('gesture-result');
const ctx = canvas.getContext("2d");


let stream = null;
let isPredicting = false;
let videoFrameId = null;

let handLandmarker;
let runningMode = "VIDEO";

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],         // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],         // Index
  [5, 9], [9, 10], [10, 11], [11, 12],    // Middle
  [9, 13], [13, 14], [14, 15], [15, 16],  // Ring
  [13, 17], [17, 18], [18, 19], [19, 20], // Pinky
  [0, 17]                                 // Palm base to pinky base
];

// Start Webcam and Prediction
async function startVideoAndPrediction() {
  if (isPredicting) return; // Prevent duplicate loops

  // Start webcam
  stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
  webcam.srcObject = stream;
  
  // Wait for video to be ready
  await webcam.play(); // ensure the video is playing

  // hide small placeholder, show full video area
  smallPlace.classList.add('d-none');
  videoSection.classList.remove('d-none');

  // set canvas pixel dimensions to match actual video pixels
  // (important for drawing coordinates to match)
  canvas.width  = webcam.videoWidth || 640;
  canvas.height = webcam.videoHeight || 480;

  isPredicting = true;
  detectHands(); // Start prediction loop
}

// Stop Webcam and Prediction
function stopVideoAndPrediction() {
  if (stream) {
    // Stop all video tracks
    stream.getTracks().forEach(track => track.stop());
    stream = null;
  }

  isPredicting = false;

  if (videoFrameId) {
    cancelAnimationFrame(videoFrameId);
    //videoFrameId = null;
  }

  // hide small placeholder, show full video area
  smallPlace.classList.remove('d-none');
  videoSection.classList.add('d-none');

  // Clear canvas and reset result
  ctx.clearRect(0,0, canvas.width || 640, canvas.height || 480);
  resultDiv.innerText = "Stopped";
}

// Initialize camera
async function setupCamera() {
  const stream = await navigator.mediaDevices.getUserMedia({ webcam: true });
  webcam.srcObject = stream;
  return new Promise(resolve => {
    webcam.onloadedmetadata = () => {
      resolve(webcame);
    };
  });
}

// Load MediaPipe
async function loadModel() {
  const vision = await FilesetResolver.forVisionTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
  );
  handLandmarker = await HandLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`
    },
    runningMode,
    numHands: 1
  });
}

const tipIds = [4, 8, 12, 16, 20];

function countFingersUp(landmarks) {
  let fingers = 0;

  console.log();
  // Thumb: compare x with previous joint (depends on hand side)
  if (landmarks[tipIds[0]].x < landmarks[tipIds[1] - 3].x) {
    fingers++;
  }

  // Other fingers: compare y with joint two steps down
  for (let i = 1; i < 5; i++) {
    if (landmarks[tipIds[i]].y < landmarks[tipIds[i] - 2].y) {
      fingers++;
    }
  }

  return fingers;
}


// Run detection loop
async function detectHands() {
  if (!isPredicting) return;

  canvas.width = webcam.videoWidth;
  canvas.height = webcam.videoHeight;

  const results = await handLandmarker.detectForVideo(webcam, performance.now());

  //put text when detect hand is open or closed
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (results.landmarks.length > 0) {
    const landmarks = results.landmarks[0]; // First hand (or loop through all hands)

    //print hand landmarks to console
    // landmarks.forEach((point, index) => {
    //   console.log(`Landmark ${index}: x=${point.x.toFixed(3)}, y=${point.y.toFixed(3)}, z=${point.z.toFixed(3)}`);
    // });

    // Draw each connection (line)
    ctx.strokeStyle = 'green';
    ctx.lineWidth = 2;

    const drawingUtils = new DrawingUtils(ctx);
    drawingUtils.drawLandmarks(results.landmarks[0]);

    HAND_CONNECTIONS.forEach(([start, end]) => {
      const p1 = landmarks[start];
      const p2 = landmarks[end];

      ctx.beginPath();
      ctx.moveTo(p1.x * canvas.width, p1.y * canvas.height);
      ctx.lineTo(p2.x * canvas.width, p2.y * canvas.height);
      ctx.stroke();
    });

    const fingerCount = countFingersUp(landmarks);

    if (fingerCount === 1) {
      console.log("1 finger → Right");
      resultDiv.innerText = "☝️ Smart Car Robot Turn Right";
      sendRightRotationMobileRobotAPI();
    } else if (fingerCount === 2) {
      console.log("2 fingers → Left");
      resultDiv.innerText = "✌️ Smart Car Robot Turn Left";
      sendLeftRotationMobileRobotAPI();
    } else if (fingerCount === 3) {
      console.log("3 fingers → Backward");
      resultDiv.innerText = "🤟 Smart Car Robot Moving Backward";
      sendReverseMobileRobotAPI();
    } else if (fingerCount === 5) {
      console.log("5 fingers → Stop");
      resultDiv.innerText = "🖐 Smart Car Robot Stopped";
      sendStopMobileRobotAPI();
    } else {
      console.log("0 fingers → Forward");
      resultDiv.innerText = "✊ Smart Car Robot Moving Forward";
      sendForwardMobileRobotAPI();
    }

    /*const isOpen = isHandOpen(results.landmarks[0]);
    if (isOpen) {
      resultDiv.innerText = "🖐 Mobile Robot Stopped";
      sendStopMobileRobotAPI();
    } 
    else if (landmarks[8] < landmarks[5] && landmarks[12] < landmarks[9] && landmarks[16] < landmarks[13]) { // All tips above bases
      resultDiv.innerText = "✊ Mobile Robot Moving Forward";
      sendForwardMobileRobotAPI();
    }
    else if (landmarks[8] < landmarks[5]) { // Thumb tip above base
      resultDiv.innerText = "👉 Mobile Robot Moving Right";
      sendRightRotationMobileRobotAPI();
    } 
    else if (landmarks[12] < landmarks[9]) { // Index tip above base
      resultDiv.innerText = "👈 Mobile Robot Moving Left";
      sendLeftRotationMobileRobotAPI();
    } 
    else if (landmarks[16] < landmarks[13]) { // Middle tip above base
      resultDiv.innerText = "👆 Mobile Robot Moving Backward";
      sendReverseMobileRobotAPI();
    }
    else {
      resultDiv.innerText = "🤚 Mobile Robot Stopped";
      sendStopMobileRobotAPI();
    }*/

  } else {
    console.log("No fingers → Stop");
    resultDiv.innerText = "No Fingers - Mobile Robot Stopped";
    sendStopMobileRobotAPI();
  }

  requestAnimationFrame(detectHands);
}

function sendStopMobileRobotAPI() {
  fetch('http://'+ipAddress+'/motor/berhenti', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ timestamp: new Date().toISOString() })
  })
  .then(res => res.json())
  .then(data => console.log("API Response:", data))
  .catch(err => console.error("API Error:", err));
}

function sendForwardMobileRobotAPI() {
  fetch('http://'+ipAddress+'/motor/maju', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ timestamp: new Date().toISOString() })
  })
  .then(res => res.json())
  .then(data => console.log("API Response:", data))
  .catch(err => console.error("API Error:", err));
}

function sendReverseMobileRobotAPI() {
  fetch('http://'+ipAddress+'/motor/mundur', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ timestamp: new Date().toISOString() })
  })
  .then(res => res.json())
  .then(data => console.log("API Response:", data))
  .catch(err => console.error("API Error:", err));
}

function sendRightRotationMobileRobotAPI() {
  fetch('http://'+ipAddress+'/motor/putarkanan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ timestamp: new Date().toISOString() })
  })
  .then(res => res.json())
  .then(data => console.log("API Response:", data))
  .catch(err => console.error("API Error:", err));
}

function sendLeftRotationMobileRobotAPI() {
  fetch('http://'+ipAddress+'/motor/putarkiri', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ timestamp: new Date().toISOString() })
  })
  .then(res => res.json())
  .then(data => console.log("API Response:", data))
  .catch(err => console.error("API Error:", err));
}





// Run everything
(async () => {
  //await setupCamera();
  await loadModel();
  detectHands();
})();

