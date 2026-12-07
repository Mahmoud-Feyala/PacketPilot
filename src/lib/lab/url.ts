export function artifactSrc(labId: string, file: string): string {
  return `/api/labs/${labId}/artifacts/${encodeURIComponent(file)}`;
}
