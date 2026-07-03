import { useMemo } from 'react';

function genShadows(count: number, max = 2000): string {
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    const x = Math.floor(Math.random() * max);
    const y = Math.floor(Math.random() * max);
    parts.push(`${x}px ${y}px #fff`);
  }
  return parts.join(',');
}

export default function StarryBackground() {
  const { s1, s2, s3 } = useMemo(
    () => ({ s1: genShadows(700), s2: genShadows(200), s3: genShadows(100) }),
    []
  );

  const css = `
.starry-bg{position:fixed;inset:0;z-index:0;overflow:hidden;pointer-events:none;background:radial-gradient(ellipse at bottom,#1b2735 0%,#090a0f 100%);}
.starry-bg .star-layer{position:absolute;top:0;left:0;background:transparent;}
.starry-bg .s1{width:1px;height:1px;box-shadow:${s1};animation:animStar 50s linear infinite;}
.starry-bg .s1:after{content:" ";position:absolute;top:2000px;width:1px;height:1px;background:transparent;box-shadow:${s1};}
.starry-bg .s2{width:2px;height:2px;box-shadow:${s2};animation:animStar 100s linear infinite;}
.starry-bg .s2:after{content:" ";position:absolute;top:2000px;width:2px;height:2px;background:transparent;box-shadow:${s2};}
.starry-bg .s3{width:3px;height:3px;box-shadow:${s3};animation:animStar 150s linear infinite;}
.starry-bg .s3:after{content:" ";position:absolute;top:2000px;width:3px;height:3px;background:transparent;box-shadow:${s3};}
@keyframes animStar{from{transform:translateY(0px)}to{transform:translateY(-2000px)}}
`;

  return (
    <>
      <style>{css}</style>
      <div className="starry-bg" aria-hidden="true">
        <div className="star-layer s1" />
        <div className="star-layer s2" />
        <div className="star-layer s3" />
      </div>
    </>
  );
}
