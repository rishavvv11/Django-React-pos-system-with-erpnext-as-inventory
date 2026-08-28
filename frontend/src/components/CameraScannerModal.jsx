import React, { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";

const SCANNER_ID = "pos-camera-scanner";

export default function CameraScannerModal({ onDetected, onClose }) {
  const scannerRef = useRef(null);
  const runningRef = useRef(false);
  const detectedRef = useRef(false);

  const [starting, setStarting] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;

    const startCamera = async () => {
      try {
        setStarting(true);
        setError("");

        // Make sure the modal/container has been rendered.
        await new Promise((resolve) => setTimeout(resolve, 100));

        if (!mounted) return;

        const scanner = new Html5Qrcode(SCANNER_ID);
        scannerRef.current = scanner;

        const cameras = await Html5Qrcode.getCameras();

        if (!mounted) return;

        if (!cameras || cameras.length === 0) {
          throw new Error("No camera found on this device.");
        }

        // Prefer rear camera when available.
        const selectedCamera =
          cameras.find((camera) =>
            /back|rear|environment/i.test(camera.label || "")
          ) || cameras[0];

        await scanner.start(
          selectedCamera.id,
          {
            fps: 10,
            qrbox: {
              width: 280,
              height: 180,
            },
            aspectRatio: 1.777778,
            disableFlip: false,
          },
          async (decodedText) => {
            if (detectedRef.current) return;

            detectedRef.current = true;

            const code = String(decodedText || "").trim();

            if (!code) {
              detectedRef.current = false;
              return;
            }

            // IMPORTANT:
            // Only call stop() if the scanner is actually running.
            if (runningRef.current) {
              try {
                await scanner.stop();
              } catch (err) {
                console.warn("Scanner stop warning:", err);
              }

              runningRef.current = false;
            }

            try {
              scanner.clear();
            } catch (err) {
              console.warn("Scanner clear warning:", err);
            }

            if (mounted) {
              onDetected(code);
            }
          },
          () => {
            // Normal frame-by-frame "nothing detected" callback.
            // Intentionally ignored.
          }
        );

        // start() successfully completed.
        runningRef.current = true;

        if (mounted) {
          setStarting(false);
        }
      } catch (err) {
        console.error("Camera scanner error:", err);

        if (!mounted) return;

        setStarting(false);

        let message = "Unable to start the camera.";

        if (
          err?.name === "NotAllowedError" ||
          /permission|denied/i.test(err?.message || "")
        ) {
          message =
            "Camera permission was denied. Allow camera access for localhost in your browser.";
        } else if (/not found|no camera/i.test(err?.message || "")) {
          message = "No camera was found on this device.";
        } else if (err?.message) {
          message = err.message;
        }

        setError(message);
      }
    };

    startCamera();

    // Cleanup when modal closes/unmounts.
    return () => {
      mounted = false;

      const scanner = scannerRef.current;

      if (!scanner) return;

      // DO NOT call stop() unless start() successfully completed.
      if (runningRef.current) {
        runningRef.current = false;

        scanner
          .stop()
          .catch((err) => {
            console.warn("Camera cleanup warning:", err);
          })
          .finally(() => {
            try {
              scanner.clear();
            } catch (err) {
              // Already cleared.
            }
          });
      } else {
        // Scanner never started, so just clear the element.
        try {
          scanner.clear();
        } catch (err) {
          // Nothing to clear.
        }
      }
    };
  }, [onDetected]);

  const handleClose = async () => {
    const scanner = scannerRef.current;

    if (scanner && runningRef.current) {
      runningRef.current = false;

      try {
        await scanner.stop();
      } catch (err) {
        console.warn("Camera stop warning:", err);
      }

      try {
        scanner.clear();
      } catch (err) {
        // Already cleared.
      }
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-[9999] bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-[460px] bg-white rounded-2xl shadow-2xl overflow-hidden">

        {/* Header */}
        <div className="bg-navy px-5 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-white font-bold text-base">
              📷 Scan Barcode / IMEI
            </h2>

            <p className="text-[#94A3B8] text-xs mt-1">
              Point the camera at the barcode or IMEI
            </p>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-lg"
          >
            ✕
          </button>
        </div>

        {/* Camera */}
        <div className="p-5">

          <div className="relative w-full aspect-video bg-black rounded-xl overflow-hidden">

            <div
              id={SCANNER_ID}
              className="absolute inset-0 w-full h-full"
            />

            {/* Starting */}
            {starting && !error && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black text-white pointer-events-none">
                <div className="text-4xl mb-3">
                  📷
                </div>

                <p className="text-sm font-semibold">
                  Starting camera…
                </p>

                <p className="text-xs text-gray-400 mt-1">
                  Please allow camera access
                </p>
              </div>
            )}

            {/* Error */}
            {error && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black text-center px-6">

                <div className="text-4xl mb-3">
                  ⚠️
                </div>

                <p className="text-white text-sm font-semibold mb-2">
                  Camera unavailable
                </p>

                <p className="text-gray-300 text-xs leading-5">
                  {error}
                </p>

              </div>
            )}

          </div>

          {/* Instructions */}
          {!error && (
            <div className="mt-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-4 py-3">

              <p className="text-xs font-semibold text-navy mb-1">
                How to scan
              </p>

              <p className="text-xs text-[#64748B] leading-5">
                Hold the barcode or IMEI inside the camera frame.
                Keep it steady until it is detected.
              </p>

            </div>
          )}

          {/* Close */}
          <button
            type="button"
            onClick={handleClose}
            className="w-full h-10 mt-4 rounded-lg border border-[#D1D5DB] text-sm font-semibold text-[#374151] hover:bg-[#F8FAFC]"
          >
            Cancel
          </button>

        </div>
      </div>
    </div>
  );
}

