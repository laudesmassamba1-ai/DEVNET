import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";

/** Une entrée de réglage : son nom, ce qu'elle vaut, et la porte vers la suite. */
export function Go({ icon, label, say, onClick, danger = false, count = 0 }: { icon: FxIconName; label: string; say?: string; onClick: () => void; danger?: boolean; count?: number }) {
  return (
    <button type="button" className={`ms-go${danger ? " dm-del" : ""}`} onClick={onClick}>
      <FxIcon name={icon} size={20} /><span><b>{label}</b>{say ? <small>{say}</small> : null}</span>
      {count > 0 ? <em className="ms-go__n">{count}</em> : null}
      {danger ? null : <FxIcon name="chev" size={18} />}
    </button>
  );
}

/** Un seul choix parmi plusieurs, chacun expliqué. */
export function Choices({ name, value, rows, onPick, disabled = false, note }: { name: string; value: string; rows: readonly { id: string; label: string; say?: string }[]; onPick: (id: string) => void; disabled?: boolean; note?: string }) {
  return (
    <fieldset className="ms-choices" disabled={disabled}>
      {rows.map((one) => <label key={one.id}><input type="radio" name={name} checked={value === one.id} onChange={() => onPick(one.id)} /><span><b>{one.label}</b>{one.say ? <small>{one.say}</small> : null}</span><i className="ms-tick"><FxIcon name="check" size={15} /></i></label>)}
      {note ? <p className="lvs-note">{note}</p> : null}
    </fieldset>
  );
}

/** Une question à laquelle on répond par oui ou par non. */
export function Switch({ label, say, on, onChange, disabled }: { label: string; say?: string; on: boolean; onChange: (next: boolean) => void; disabled?: boolean }) {
  return <label className="ms-switch"><span><b>{label}</b>{say ? <small>{say}</small> : null}</span><input type="checkbox" role="switch" disabled={disabled} checked={on} onChange={(e) => onChange(e.target.checked)} /></label>;
}
