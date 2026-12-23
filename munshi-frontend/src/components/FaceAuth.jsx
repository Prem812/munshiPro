import React, { useRef, useEffect, useState } from 'react';
import Webcam from 'react-webcam';
import * as faceapi from 'face-api.js';
import { ShieldCheck, ScanFace, XCircle, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';

export default function FaceAuth({ onVerificationSuccess, onClose, onFallbackToOtp }) {
  const webcamRef = useRef(null);
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [scanStatus, setScanStatus] = useState('Initializing AI Models...');
  const [livenessPassed, setLivenessPassed] = useState(false);

  useEffect(() => {
    const loadModels = async () => {
      try {
        const MODEL_URL = '/models';
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
          faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
        ]);
        setIsModelLoaded(true);
        setScanStatus('Please look at the camera & Blink your eyes.');
      } catch (error) {
        console.error("Model Load Error:", error);
        toast.error("AI Models load failed. Ensure 'models' folder exists in public.");
        setScanStatus('Model loading failed.');
      }
    };
    loadModels();
  }, []);

  const calculateEAR = (eye) => {
    const vertical1 = Math.hypot(eye[1].x - eye[5].x, eye[1].y - eye[5].y);
    const vertical2 = Math.hypot(eye[2].x - eye[4].x, eye[2].y - eye[4].y);
    const horizontal = Math.hypot(eye[0].x - eye[3].x, eye[0].y - eye[3].y);
    return (vertical1 + vertical2) / (2.0 * horizontal);
  };

  useEffect(() => {
    let interval;
    if (isModelLoaded) {
      interval = setInterval(async () => {
        const video = webcamRef.current?.video;
        
        // 🔥 FIX: Video load hone ka wait karein warna Box.constructor error aayega
        if (video && video.readyState === 4 && video.videoWidth > 0 && video.videoHeight > 0) {
          try {
            const detection = await faceapi.detectSingleFace(video, new faceapi.TinyFaceDetectorOptions())
              .withFaceLandmarks()
              .withFaceDescriptor();

            if (detection) {
              const landmarks = detection.landmarks;
              const leftEye = landmarks.getLeftEye();
              const rightEye = landmarks.getRightEye();

              const leftEAR = calculateEAR(leftEye);
              const rightEAR = calculateEAR(rightEye);
              const averageEAR = (leftEAR + rightEAR) / 2;

              if (averageEAR < 0.25 && !livenessPassed) {
                setLivenessPassed(true);
                setScanStatus('Liveness Verified! Saving Identity...');
                
                const faceDescriptor = Array.from(detection.descriptor);
                
                setTimeout(() => {
                  onVerificationSuccess(faceDescriptor);
                }, 1000); 
                
                clearInterval(interval);
              } else if (!livenessPassed) {
                setScanStatus('Face Detected. Please BLINK to verify liveness.');
              }
            } else {
              setScanStatus('No face detected. Stay in frame.');
            }
          } catch (e) {
            console.warn("Detection skipped this frame", e);
          }
        }
      }, 500);
    }
    return () => clearInterval(interval);
  }, [isModelLoaded, livenessPassed]);

  return (
    <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-sm flex items-center justify-center p-4 z-[9999]">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden relative">
        <button onClick={onClose} className="absolute top-4 right-4 text-slate-400 hover:text-red-500 z-10">
          <XCircle size={28} />
        </button>

        <div className="p-6 text-center bg-slate-800 text-white">
          <ScanFace size={48} className="mx-auto text-blue-400 mb-2" />
          <h2 className="text-xl font-black">Superadmin Face Auth</h2>
          <p className="text-xs text-slate-300 mt-1">Bank-Level Security with Liveness Detection</p>
        </div>

        <div className="p-6">
          <div className="relative rounded-2xl overflow-hidden bg-slate-900 aspect-video flex items-center justify-center border-4 border-slate-100 shadow-inner">
            {!isModelLoaded ? (
              <div className="flex flex-col items-center text-blue-400">
                <Loader2 className="animate-spin mb-2" size={32} />
                <p className="text-xs font-bold uppercase tracking-widest">Warming up AI...</p>
              </div>
            ) : (
              <Webcam
                audio={false}
                ref={webcamRef}
                screenshotFormat="image/jpeg"
                videoConstraints={{ facingMode: "user" }}
                className="w-full h-full object-cover transform scale-x-[-1]" 
              />
            )}

            {isModelLoaded && !livenessPassed && (
              <div className="absolute inset-0 border-b-2 border-blue-500 animate-[scan_2s_ease-in-out_infinite] bg-gradient-to-b from-transparent to-blue-500/20" style={{ height: '50%' }}></div>
            )}
            
            {livenessPassed && (
              <div className="absolute inset-0 bg-green-500/20 border-4 border-green-500 flex items-center justify-center backdrop-blur-sm">
                <ShieldCheck size={64} className="text-green-500" />
              </div>
            )}
          </div>

          <div className="mt-6 bg-slate-50 border border-slate-200 rounded-xl p-4 text-center">
            <p className={`text-sm font-bold flex items-center justify-center gap-2 ${livenessPassed ? 'text-green-600' : 'text-blue-600'}`}>
              {livenessPassed ? <ShieldCheck size={18} /> : <Loader2 className="animate-spin" size={18} />}
              {scanStatus}
            </p>
          </div>

          <div className="mt-5 text-center">
             <p className="text-[10px] text-slate-400 font-bold mb-1.5 uppercase tracking-wider">Having trouble or low light?</p>
             <button 
               onClick={onFallbackToOtp}
               className="text-sm font-black text-blue-600 hover:text-blue-800 underline underline-offset-4 transition-colors"
             >
               Emergency: Login via OTP
             </button>
          </div>
        </div>
      </div>
    </div>
  );
}