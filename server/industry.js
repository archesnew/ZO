// Evaluate constraints separately so adding buildings cannot hide a lack of
// workers, raw materials or customers.
export function industryAssessment(world) {
  const economy=world.economy, production=economy.production??{}, crafts=economy.crafts??{};
  const workshops=world.lots.filter(l=>l?.kind==='workshop'&&l.status==='ready').length;
  const artisans=Math.max(0,production.artisans??0);
  const products=Object.keys(crafts.skills??{}).filter(id=>crafts.skills[id]!=null);
  const markets=economy.neighborDemand??[], trust=economy.trust??[];
  const opportunities=products.map(id=>{
    const demand=markets.reduce((n,m,i)=>n+((trust[i]??0)>0?Math.max(0,m?.[id]??0):0),0);
    const stock=Math.max(0,crafts.stock?.[id]??0);
    return {id,demand,stock,unmet:Math.max(0,demand-stock)};
  });
  const unmet=opportunities.reduce((n,p)=>n+p.unmet,0);
  const shortages=[...new Set(production.shortages??[])];
  const capacity=workshops*6;
  const bottleneck=workshops>0 && artisans>=capacity*.9;
  const expand=shortages.length===0 && (workshops===0?artisans>=3:bottleneck&&unmet>=12);
  return {workshops,artisans,capacity,unmet,shortages,opportunities,expand};
}
