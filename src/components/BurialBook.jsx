import React, { useEffect, useState } from 'react';
import { formatCityDate } from '../world/calendar';

export default function BurialBook({ cemetery }) {
  const [opened,setOpened]=useState(false);
  const [page,setPage]=useState(0);
  const [graves,setGraves]=useState([]);
  const [status,setStatus]=useState('');
  useEffect(()=>{
    if (!opened) return;
    const controller=new AbortController();
    fetch('/api/cemetery?page='+page,{signal:controller.signal})
      .then(response=>{if (!response.ok) throw Error('unavailable');return response.json();})
      .then(data=>{setGraves(data.graves);setStatus('');})
      .catch(error=>{if (error.name!=='AbortError') setStatus('Книга временно недоступна. Откройте её ещё раз.');});
    return ()=>controller.abort();
  },[opened,page,cemetery?.buried]);
  return <details className="border-b border-[#D4AF37]/20" onToggle={e=>{if (e.target!==e.currentTarget) return;setStatus(e.currentTarget.open?'Загружаем книгу…':'');setOpened(e.currentTarget.open);}}>
    <summary className="cursor-pointer py-3 text-sm text-[#f3e5ab]">Память города</summary>
    <p className="mb-3 text-xs text-[#d5bf93]">Тихая роща · именных могил {cemetery.buried}.
      {cemetery.pending>0 && ' Ожидают погребения '+cemetery.pending+'.'}</p>
    {cemetery.historical>0 && <p className="mb-3 text-xs text-[#d5bf93]">До введения книги город потерял {cemetery.historical} жителей. Их память хранит общий камень.</p>}
    {status ? <p className="mb-3 text-xs">{status}</p> : <ul className="mb-3 space-y-3 text-xs text-[#e2d5bd]">
      {graves.map(grave=><li key={grave.id}>
        <strong>{grave.name}</strong>
        <div>{grave.born==null ? 'Рождение не записано' : formatCityDate(grave.born)} — {formatCityDate(grave.died)}</div>
        <div className="text-[#d5bf93]">Причина ухода · {grave.cause}</div>
        <div className="text-[#d5bf93]">Участок {grave.ground+1} · могила {grave.slot+1}</div>
      </li>)}
    </ul>}
    {cemetery.buried>32 && <div className="mb-3 flex justify-between text-xs">
      <button type="button" className="disabled:opacity-40" disabled={page===0} onClick={()=>{setStatus('Загружаем книгу…');setPage(p=>p-1);}}>Назад</button>
      <span>{page+1}</span>
      <button type="button" className="disabled:opacity-40" disabled={(page+1)*32>=cemetery.buried} onClick={()=>{setStatus('Загружаем книгу…');setPage(p=>p+1);}}>Дальше</button>
    </div>}
  </details>;
}
