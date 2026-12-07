/** DELETE on an upload route; it rejects with the `errorCode` of the response, if it has one. */
export async function deleteUpload(url: string): Promise<void> {
  const response = await fetch(url, { method: 'DELETE', credentials: 'include' });
  if (response.ok) return;
  const body = (await response.json().catch(() => ({}))) as { errorCode?: string };
  throw new Error(body.errorCode);
}
