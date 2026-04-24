import nebulaImg from '../assets/Space Nebula/Assets/Layers/back.png'
import planet1 from '../assets/Space Nebula/Assets/Layers/Planets/planet-1.png'
import planet2 from '../assets/Space Nebula/Assets/Layers/Planets/planet-2.png'
import StarField from './StarField'

const PLANETS = [
  // 기존
  { src: planet1, bottom: '8%',  right: '6%',  size: 160, anim: 'float 7s ease-in-out infinite',         delay: '0s' },
  { src: planet2, bottom: '30%', right: '3%',  size: 90,  anim: 'float-reverse 5s ease-in-out infinite', delay: '1s' },
  { src: planet1, top: '10%',    left: '4%',   size: 70,  anim: 'drift 9s ease-in-out infinite',         delay: '2s' },
  { src: planet2, top: '35%',    left: '2%',   size: 50,  anim: 'float 8s ease-in-out infinite',         delay: '3s' },
  { src: planet1, bottom: '15%', left: '8%',   size: 45,  anim: 'drift 11s ease-in-out infinite',        delay: '0.5s' },
  // 외곽 대형
  { src: planet2, top: '-5%',    right: '-3%', size: 220, anim: 'float 10s ease-in-out infinite',        delay: '1.5s' },
  { src: planet1, bottom: '-6%', left: '-2%',  size: 200, anim: 'float-reverse 12s ease-in-out infinite',delay: '0s' },
  { src: planet2, top: '45%',    right: '-4%', size: 180, anim: 'drift 14s ease-in-out infinite',        delay: '2s' },
]

export default function SpaceBackground() {
  return (
    <div className="absolute inset-0 -z-10 overflow-hidden bg-[#0a0010]">
      {/* base layer: full screen nebula */}
      <div
        className="absolute inset-0 [image-rendering:pixelated]"
        style={{
          backgroundImage: `url(${nebulaImg})`,
          backgroundRepeat: 'no-repeat',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          opacity: 0.5,
        }}
      />
      {/* dark overlay for readability */}
      <div className="absolute inset-0 bg-black/50" />
      <StarField />
      {PLANETS.map((p, i) => (
        <img
          key={i}
          src={p.src}
          alt=""
          className="absolute [image-rendering:pixelated] opacity-90"
          style={{
            width: p.size,
            bottom: p.bottom,
            right: p.right,
            top: p.top,
            left: p.left,
            animation: p.anim,
            animationDelay: p.delay,
          }}
        />
      ))}
    </div>
  )
}
