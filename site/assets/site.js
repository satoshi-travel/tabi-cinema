// 夜空の星を描く(装飾のみ)
{
  const NS='http://www.w3.org/2000/svg';
  const draw=(id,n)=>{
    const s=document.getElementById(id); if(!s) return;
    const W=s.clientWidth||1200,H=s.clientHeight||700;
    s.setAttribute('viewBox',`0 0 ${W} ${H}`);
    let seed=id.length*97+7; const r=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
    let out='';
    for(let i=0;i<n;i++){
      const x=r()*W,y=r()*H,sz=r()<.92?r()*1.2+.4:r()*1.6+1.4,o=(r()*.6+.3).toFixed(2);
      const tw=r()<.3?` class="twinkle" style="animation-delay:${(r()*4).toFixed(1)}s"`:'';
      out+=`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${sz.toFixed(2)}" fill="#fff" opacity="${o}"${tw}/>`;
    }
    out+=`<ellipse cx="${W*.72}" cy="${H*.2}" rx="${W*.38}" ry="${H*.09}" fill="#b04bff" opacity=".08" transform="rotate(-18 ${W*.72} ${H*.2})"/>`;
    s.innerHTML=out;
  };
  const all=()=>{draw('stars',Math.round(innerWidth/5));draw('stars2',Math.round(innerWidth/9))};
  all();
  const ro=new ResizeObserver(all); ro.observe(document.body);
}
