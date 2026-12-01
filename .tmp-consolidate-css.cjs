const fs = require('node:fs');
const postcss = require('postcss');

const path = 'src/styles.css';
const root = postcss.parse(fs.readFileSync(path, 'utf8'));
const groups = new Map();
for (const node of root.nodes) {
  if (node.type !== 'rule') continue;
  const rules = groups.get(node.selector) ?? [];
  rules.push(node);
  groups.set(node.selector, rules);
}

for (const rules of groups.values()) {
  if (rules.length < 2) continue;
  const latest = rules[rules.length - 1];
  const declarations = rules.flatMap((rule) => rule.nodes.map((node) => node.clone()));
  latest.removeAll();
  latest.append(...declarations);
  for (const earlier of rules.slice(0, -1)) earlier.remove();
}

root.walkComments((comment) => {
  if (comment.text.includes('Letterpress desk')) comment.remove();
});
fs.writeFileSync(path, root.toString());
