/** Present legacy service language without changing stored records or API keys. */
export function workspaceTerminology(value: string): string {
  return value.replace(/(?<![a-z0-9])customer(s?)(?![a-z0-9])/gi, (word: string, plural: string) => {
    const label = plural ? 'workspaces' : 'workspace';
    return word[0] === 'C' ? label[0].toUpperCase() + label.slice(1) : label;
  });
}

export function workspaceActionLabel(action: string): string {
  return workspaceTerminology(action.replaceAll('_', ' '));
}
