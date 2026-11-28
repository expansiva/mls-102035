/// <mls fileReference="_102035_/l2/solution/helpers/withActualProject.ts" enhancement="_blank"/>

/**
 * Runs `work` with another current project and puts the previous one back (l4_p4_199).
 * In the browser `mls.actualProject` is read-only (an `export let` of the bundle): only `mls.setActualProject` changes it.
 * The collabmsg host has a plain object with no `setActualProject`: only the direct write changes it. This is the one place
 * that knows both; nothing else writes `mls.actualProject`.
 */
export async function withActualProject<T>(project: number, work: () => Promise<T>): Promise<T> {
  const host = mls as unknown as { actualProject: number | undefined; setActualProject?: (value: number | undefined) => void };
  const previous = host.actualProject;
  if (previous === project) return work();
  const set = (value: number | undefined): void => {
    if (typeof host.setActualProject === 'function') host.setActualProject(value);
    else host.actualProject = value;
  };
  set(project);
  try {
    return await work();
  } finally {
    set(previous);
  }
}
