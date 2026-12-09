(() => {
  const desktop=matchMedia('(min-width:761px)').matches;
  const path=location.pathname.replace(/\/$/,'');
  const [fragment,query]=location.hash.slice(1).split('?');
  const params=new URLSearchParams(location.search);
  for(const [key,value] of new URLSearchParams(query))params.set(key,value);
  const roles=['bm','mm','sv'];
  const topics={talents:'talents',play:'play',gear:'gear',stats:'gear',pros:'about',races:'choices',profs:'choices'};
  if(path==='/mrgl-dev/hunter'){
    if(desktop){
      try {const saved=params.get('theme')||localStorage.getItem('theme');if(saved==='light'||saved==='dark')document.documentElement.dataset.theme=saved;} catch {}
      return;
    }
    const [role,topic]=fragment.split('/');
    const dest=new URL('/mrgl-dev/classes/hunter/'+(roles.includes(role)?role+'/':''),location.origin);
    dest.search=params.toString();dest.hash={about:'pros',choices:'races'}[topic]||topic||'';
    location.replace(dest.href);
  } else if(desktop && (!fragment||fragment==='specs'||topics[fragment])){
    const last=path.split('/').pop();
    const role=roles.includes(last)?last:topics[fragment]?'bm':'class';
    const dest=new URL('/mrgl-dev/hunter/',location.origin);
    dest.search=params.toString();dest.hash=role+(topics[fragment]?'/'+topics[fragment]:'');
    location.replace(dest.href);
  }
})();
