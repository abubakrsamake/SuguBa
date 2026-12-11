export type PermissionEntry = { code: string; editable: boolean };

export default function RolesPermissions({ permissions, catalog, onChange }: {
  permissions: string[]; catalog?: PermissionEntry[]; onChange?: (next: string[]) => void;
}) {
  if (!catalog || !onChange) return <div className="permission-list">{permissions.map(p => <span className="permission-chip" key={p}>{p}</span>)}</div>;
  const toggle = (code: string) => onChange(permissions.includes(code) ? permissions.filter(p => p !== code) : [...permissions, code]);
  return <fieldset className="permission-picker"><legend>Permissions effectives</legend>{catalog.map(({code, editable}) =>
    <label key={code}><input type="checkbox" checked={permissions.includes(code)} disabled={!editable} onChange={() => toggle(code)} />{code}{!editable && ' (indisponible)'}</label>)}</fieldset>;
}