let ready = false;

/** True only after the runtime bootstrap has verified the table and unique index. */
export function isOTComplyProjectBindingSchemaReady(): boolean {
  return ready;
}

export function setOTComplyProjectBindingSchemaReady(value: boolean): void {
  ready = value;
}