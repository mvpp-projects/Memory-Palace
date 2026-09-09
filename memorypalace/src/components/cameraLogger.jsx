import { useEffect } from "react";
import { useThree } from "@react-three/fiber";

function CameraLogger() {
  const { camera, controls } = useThree();

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key.toLowerCase() === "c") {
        const camPos = [
          Number(camera.position.x.toFixed(3)),
          Number(camera.position.y.toFixed(3)),
          Number(camera.position.z.toFixed(3)),
        ];

        const targetPos = controls?.target
          ? [
              Number(controls.target.x.toFixed(3)),
              Number(controls.target.y.toFixed(3)),
              Number(controls.target.z.toFixed(3)),
            ]
          : [0, 0, 0];

        console.log(`{ camera: [${camPos.join(", ")}], target: [${targetPos.join(", ")}] },`);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [camera, controls]);

  return null;
}

export default CameraLogger;