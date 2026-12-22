import { query } from '../config/db.js';
import { HttpError } from './http.js';

const prep = (data, cols, jsonCols = []) => {
  const o = {};
  for (const c of cols) if (data[c] !== undefined) o[c] = jsonCols.includes(c) && data[c] !== null ? JSON.stringify(data[c]) : data[c];
  return o;
};

export async function insertRow(table, data, cols, jsonCols) {
  const o = prep(data, cols, jsonCols);
  const keys = Object.keys(o);
  const r = await query(`INSERT INTO \`${table}\` (${keys.map((k) => `\`${k}\``).join(',')}) VALUES (${keys.map(() => '?').join(',')})`, keys.map((k) => o[k]));
  return r.insertId;
}

export async function updateRow(table, id, data, cols, jsonCols) {
  const o = prep(data, cols, jsonCols);
  const keys = Object.keys(o);
  if (!keys.length) return;
  const r = await query(`UPDATE \`${table}\` SET ${keys.map((k) => `\`${k}\`=?`).join(',')} WHERE id=?`, [...keys.map((k) => o[k]), id]);
  if (!r.affectedRows) throw new HttpError(404, 'Record not found');
}

export async function deleteRow(table, id) {
  const r = await query(`DELETE FROM \`${table}\` WHERE id=?`, [id]);
  if (!r.affectedRows) throw new HttpError(404, 'Record not found');
}
