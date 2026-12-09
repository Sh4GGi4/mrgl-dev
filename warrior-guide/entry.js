// The home page, class directory and shared spec links all enter the same desktop guide.
(() => {
  const path = location.pathname.replace(/\/$/, '');
  const [fragment, query] = location.hash.slice(1).split('?');
  const params = new URLSearchParams(query ?? location.search);
  const specs = ['arms', 'fury', 'prot'];
  const desktop = matchMedia('(min-width: 761px)').matches;
  if (path === '/mrgl-dev/warrior') {
    if (desktop) return;
    const [spec, topic] = fragment.split('/');
    const legacy = new URL('/mrgl-dev/classes/warrior/', location.origin);
    if (specs.includes(spec)) legacy.pathname += spec + '/';
    const sections = {talents:'talents', play:'play', gear:'gear', about:'pros', choices:'races', basics:'faq'};
    if (topic && Object.hasOwn(sections, topic)) legacy.hash = sections[topic];
    legacy.search = params.toString();
    location.replace(legacy.href);
    return;
  }

  if (!desktop) return;
  const last = path.split('/').pop();
  let spec = path === '/mrgl-dev/arms.html' ? 'arms' : specs.includes(last) ? last : 'class';
  const topics = {talents:'talents', play:'play', rotations:'play', gear:'gear', pros:'about', races:'choices', about:'about'};
  let dest = spec;
  if (fragment && fragment !== 'surface' && fragment !== 'specs') {
    // Keep bookmarks to material that exists only in the original article.
    if (!Object.hasOwn(topics, fragment)) return;
    if (spec === 'class') spec = 'arms';
    dest = spec + '/' + topics[fragment];
  }
  const search = params.toString();
  location.replace('/mrgl-dev/warrior/#' + dest + (search ? '?' + search : ''));
})();
