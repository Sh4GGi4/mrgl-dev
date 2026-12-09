// Historic addresses remain valid entry points to the same guide on every screen.
(() => {
  const {class: slug, roles: roleList} = document.currentScript.dataset;
  const roles = roleList.split(' ');
  const path = location.pathname.replace(/\/$/, '');
  const target = new URL(slug + '/', document.currentScript.src);
  if (path === target.pathname.slice(0, -1)) return;

  const [fragment, query] = location.hash.slice(1).split('?');
  const params = new URLSearchParams(location.search);
  const oldLevel = fragment.startsWith('level=');
  for (const [key, value] of new URLSearchParams(oldLevel ? fragment : query)) params.set(key, value);
  const [anchor, chapter] = fragment.split('/');
  const alias = path.split('/').pop();
  let role = alias === 'arms.html' ? 'arms' : roles.includes(alias) ? alias : 'class';
  const topics = {
    pros:'about', about:'about', stats:'gear', talents:'talents', rotations:'play',
    combat:'play', play:'play', gear:'gear', races:'choices', choices:'choices',
    profs:'choices', more:'choices', abilities:'abilities', faq:'questions',
    trainer:'trainer', changes:'changes', basics:'basics'
  };
  const oldChapter = anchor || params.get('section');
  let topic = Object.hasOwn(topics, oldChapter) ? topics[oldChapter] : '';
  if (roles.includes(anchor) || anchor === 'class') {
    role = anchor;
    topic = Object.hasOwn(topics, chapter) ? topics[chapter] : '';
  }
  if (topic === 'trainer' || topic === 'changes') role = 'class';
  else if (role === 'class' && anchor !== 'class' && (topic || oldLevel || params.has('level') || params.has('build'))) role = roles[0];

  target.search = params.toString();
  target.hash = role + (topic ? '/' + topic : '');
  location.replace(target.href);
})();
