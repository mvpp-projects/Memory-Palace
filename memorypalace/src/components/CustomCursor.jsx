import { useEffect, useRef } from 'react';
import './CustomCursor.css';

export default function CustomCursor() {
  const dotRef = useRef(null);
  const circleRef = useRef(null);

  const mouse = useRef({
    x: 0,
    y: 0,
  });

  const circle = useRef({
    x: 0,
    y: 0,
  });

  useEffect(() => {
    const handleMouseMove = (event) => {
      mouse.current.x = event.clientX
      mouse.current.y = event.clientY

      if (dotRef.current) {
        dotRef.current.style.transform = `
          translate3d(
            ${event.clientX}px,
            ${event.clientY}px,
            0
          )
          translate(-50%, -50%)
        `
      }
    }

    window.addEventListener('mousemove', handleMouseMove, true)

    let animationFrame

    const animate = () => {
      // Smaller value = more trailing
      // Larger value = follows faster
      const speed = 0.15

      circle.current.x +=
        (mouse.current.x - circle.current.x) * speed

      circle.current.y +=
        (mouse.current.y - circle.current.y) * speed

      if (circleRef.current) {
        circleRef.current.style.transform = `
          translate3d(
            ${circle.current.x}px,
            ${circle.current.y}px,
            0
          )
          translate(-50%, -50%)
        `
      }

      animationFrame = requestAnimationFrame(animate)
    }

    animate()

    return () => {
      window.removeEventListener('mousemove', handleMouseMove, true)
      cancelAnimationFrame(animationFrame)
    }
  }, []);

  return (
    <>
      <div
        ref={circleRef}
        className="custom-cursor-circle"
      />

      <div
        ref={dotRef}
        className="custom-cursor-dot"
      />
    </>
  );
}
