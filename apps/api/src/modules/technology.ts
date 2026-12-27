const catalog = [
  ['react', 'React', 'React.js', 'ReactJS'],
  ['nextjs', 'Next.js', 'Next JS'],
  ['nodejs', 'Node.js', 'Node JS'],
  ['nestjs', 'NestJS', 'Nest.js', 'Nest JS'],
  ['typescript', 'TypeScript', 'TS'],
  ['javascript', 'JavaScript', 'JS'],
  ['postgresql', 'PostgreSQL', 'Postgres'],
  ['tailwindcss', 'Tailwind CSS', 'Tailwind'],
  ['tanstack-query', 'TanStack Query', 'React Query'],
  ['kubernetes', 'Kubernetes', 'K8s'],
  ['cicd', 'CI/CD', 'CI-CD'],
  ['aws', 'AWS', 'Amazon Web Services'],
  ['expressjs', 'Express.js', 'Express'],
  ['docker', 'Docker'],
  ['llm', 'LLM'],
  ['ai-automation', 'AI Automation'],
] as const;

function key(value: string) {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

const byAlias = new Map<string, { id: string; name: string }>();
for (const [id, name, ...aliases] of catalog) {
  for (const alias of [id, name, ...aliases]) {
    byAlias.set(key(alias), { id, name });
  }
}

export function technology(value: string) {
  const id = key(value);
  return byAlias.get(id) ?? { id, name: value.trim() };
}

export function technologyNormalizer(labels: string[] = []) {
  const original = new Map(labels.map((label) => [key(label), label]));
  const unknown = new Map<string, string>();
  function ids(values: string[]) {
    const result = new Set<string>();
    for (const value of values) {
      const { id, name } = technology(value);
      result.add(id);
      if (!byAlias.has(id) && !unknown.has(id))
        unknown.set(id, original.get(id) ?? name);
    }
    return [...result];
  }
  return { ids, unknown };
}
