import { useState } from 'react';

export const skillOptions = [
  'C', 'C++', 'C#', 'Java', 'JavaScript', 'TypeScript', 'Python', 'SQL', 'Go', 'Rust', 'Kotlin', 'Swift',
  'HTML', 'CSS', 'React', 'Next.js', 'Angular', 'Vue.js', 'Tailwind CSS', 'Flutter', 'React Native',
  'Node.js', 'Express.js', 'Django', 'FastAPI', 'Spring Boot', 'REST APIs', 'GraphQL',
  'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'Prisma', 'Git', 'GitHub Actions',
  'Docker', 'Kubernetes', 'Linux', 'AWS', 'Azure', 'Google Cloud', 'Terraform',
  'Jest', 'Playwright', 'Selenium', 'Postman', 'Pandas', 'NumPy', 'Power BI', 'Tableau',
  'Machine Learning', 'Data Structures', 'Figma', 'Accessibility', 'Agile',
];

export function mergeSkills(...values: string[]) {
  const skills = new Map<string, string>();
  for (const value of values) {
    for (const item of value.split(/[,;\n]/)) {
      const skill = item.trim();
      if (skill && !skills.has(skill.toLowerCase())) skills.set(skill.toLowerCase(), skill);
    }
  }
  return [...skills.values()];
}

export function SkillPicker({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const selected = mergeSkills(value);
  const search = query.trim().toLowerCase();
  const matches = skillOptions.filter((skill) => skill.toLowerCase().includes(search)
    && !selected.some((item) => item.toLowerCase() === skill.toLowerCase()));
  const add = (skill: string) => {
    onChange(mergeSkills(value, skill).join(', '));
    setQuery('');
  };

  return (
    <>
      {selected.length > 0 && <ul className="profile-chips" aria-label="Your skills">
        {selected.map((skill) => <li key={skill}>
          <button type="button" className="profile-chip selected" aria-label={`Remove ${skill}`}
            onClick={() => onChange(selected.filter((item) => item !== skill).join(', '))}>{skill}<span aria-hidden="true">×</span></button>
        </li>)}
      </ul>}
      <label className="profile-field">
        <span>Search or enter a skill</span>
        <input value={query} maxLength={100} placeholder="e.g. React or PostgreSQL" onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            if (search) add(matches.find((skill) => skill.toLowerCase() === search) ?? query);
          }} />
      </label>
      {search && !selected.some((skill) => skill.toLowerCase() === search)
        && !matches.some((skill) => skill.toLowerCase() === search)
        && <button type="button" className="secondary-button" onClick={() => add(query)}>Add “{query.trim()}”</button>}
      <ul className="profile-chips" aria-label="Suggested skills">
        {matches.slice(0, showAll || search ? undefined : 12).map((skill) => <li key={skill}>
          <button type="button" className="profile-chip" onClick={() => add(skill)}>{skill} <span aria-hidden="true">+</span></button>
        </li>)}
      </ul>
      {!search && matches.length > 12 && <button type="button" className="text-button" onClick={() => setShowAll(!showAll)}>
        {showAll ? 'Show fewer skills' : 'Show all skills'}
      </button>}
    </>
  );
}

type RecordField<Entry> = { key: keyof Entry; label: string; type?: 'date' | 'url' | 'textarea' };

function EditableDate({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [precision, setPrecision] = useState(/^\d{4}-\d{2}$/.test(value) ? 'month' : 'date');
  const monthOnly = precision === 'month';
  return (
    <div className="profile-field">
      <label className="profile-field">
        <span>{label}{monthOnly ? ' (month and year)' : ''}</span>
        <input type={precision} pattern={monthOnly ? '[0-9]{4}-(0[1-9]|1[0-2])' : undefined}
          placeholder={monthOnly ? 'YYYY-MM' : undefined} value={monthOnly ? value.slice(0, 7) : value.length === 10 ? value : ''}
          onChange={(event) => onChange(event.target.value)} />
      </label>
      <button type="button" className="text-button date-precision" onClick={() => {
        setPrecision(monthOnly ? 'date' : 'month');
        if (!monthOnly && value) onChange(value.slice(0, 7));
      }}>{monthOnly ? 'Enter exact date' : 'Enter month and year only'}</button>
    </div>
  );
}

export function ProfileRecords<Entry extends Record<keyof Entry, string>>({ title, itemLabel, records, empty, fields, heading, subtitle, onChange, disabled }: {
  title: string;
  itemLabel: string;
  records: Entry[];
  empty: Entry;
  fields: RecordField<Entry>[];
  heading: (record: Entry) => string;
  subtitle: (record: Entry) => string;
  onChange: (records: Entry[]) => void;
  disabled: boolean;
}) {
  const [editing, setEditing] = useState<number | null>(null);
  return (
    <fieldset className="profile-section profile-records" disabled={disabled}>
      <legend>{title}</legend>
      {records.map((record, index) => (
        <article className="profile-record" key={index}>
          <header className="queue-heading">
            <div>
              <h3>{heading(record) || `New ${itemLabel}`}</h3>
              {subtitle(record) && <p>{subtitle(record)}</p>}
            </div>
            <div className="workspace-actions">
              <button type="button" className="text-button" aria-expanded={editing === index}
                onClick={() => setEditing(editing === index ? null : index)}>{editing === index ? 'Done editing' : 'Edit'}</button>
              <button type="button" className="text-button" aria-label={`Delete ${heading(record) || itemLabel}`}
                onClick={() => {
                  onChange(records.filter((_, position) => position !== index));
                  setEditing(null);
                }}>Delete</button>
            </div>
          </header>
          {editing === index && <div className="profile-fields profile-record-fields">
            {fields.map(({ key, label, type }) => {
              const value = record[key];
              const update = (next: string) => onChange(records.map((item, position) => position === index ? { ...item, [key]: next } : item));
              if (type === 'date') return <EditableDate key={String(key)} label={label} value={value} onChange={update} />;
              return <label className={type === 'textarea' ? 'profile-field profile-wide' : 'profile-field'} key={String(key)}>
                <span>{label}</span>
                {type === 'textarea' ? <textarea rows={4} maxLength={2000} value={value} onChange={(event) => update(event.target.value)} />
                  : <input type={type ?? 'text'} maxLength={type === 'url' ? 500 : 254} pattern={type === 'url' ? 'https://.+' : undefined}
                    value={value} onChange={(event) => update(event.target.value)} />}
              </label>;
            })}
          </div>}
        </article>
      ))}
      <button type="button" className="secondary-button" onClick={() => {
        onChange([...records, { ...empty }]);
        setEditing(records.length);
      }}>Add {itemLabel}</button>
    </fieldset>
  );
}
