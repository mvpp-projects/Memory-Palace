import './StarryBackground.css';
const stars = Array.from({ length: 160 }, (_, index) => ({
  left: `${((index * 73.37 + 13.1) % 100).toFixed(2)}%`,
  top: `${((index * index * 17.13 + 7.7) % 100).toFixed(2)}%`,
  width: index % 9 === 0 ? 2 : 1,
  height: index % 9 === 0 ? 2 : 1,
  animationDelay: `${-(index % 13)}s`,
  animationDuration: `${4 + index % 5}s`,
}));
export default function StarryBackground() {
  return <div className="starry-background" aria-hidden="true">
    {stars.map((style, index) => <span key={index} style={style} />)}
  </div>;
}
