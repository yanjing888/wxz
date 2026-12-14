// Small part illustrations use the same two-column instrument list as the other benches.
const shapes=[
  '<ellipse cx="24" cy="30" rx="14" ry="3" fill="#a2acaf"/><path d="M32 30V3h-2v27"/><rect x="14" y="6" width="15" height="23" rx="2" fill="#e5e2cf"/><rect x="19" y="10" width="4" height="14" rx="2" fill="#e6b952"/>',
  '<path fill="#bec6c8" d="M5 10l6-5h31v20l-5 4H5z"/><path fill="#e8e9e1" d="M5 10h32v19H5z"/><path d="M10 14h13m-13 4h13m-13 4h13"/><rect x="27" y="15" width="6" height="9" fill="#328066"/>',
  '<path fill="#535e66" d="M6 16v6a18 9 0 0 0 36 0v-6"/><ellipse cx="24" cy="16" rx="18" ry="10" fill="#a6b1b6"/><ellipse cx="24" cy="16" rx="11" ry="6" fill="#d6e8ee"/><ellipse cx="24" cy="16" rx="5" ry="3" fill="none"/>',
  '<path d="M15 5h18v6H15z" fill="#ced4d2"/><path d="M14 11v16h20V11" fill="#aec1c7"/><path d="M13 27l21-16" stroke="#367f94" stroke-width="3"/><path d="M34 18h7v2h-7z"/>',
  '<g transform="rotate(37 24 18)"><rect x="17" y="4" width="14" height="27" rx="2" fill="#515f69"/><rect x="14" y="4" width="20" height="9" rx="2" fill="#9aabb5"/><path d="M18 19h13M18 22h13" stroke="#cbd8d9"/></g>',
  '<rect x="22" y="4" width="10" height="27" rx="2" fill="#c3cdd1"/><circle cx="18" cy="13" r="6" fill="#242d32"/><path stroke="#f3f4eb" d="M18 8v3"/>',
  '<path fill="#dae1e5" d="M20 4h12v20h-12z"/><path d="M19 8h14v5H19z" fill="#8799a6"/><path fill="#354957" d="M21 24h10v5H21zM19 33l13-4"/>',
  '<path d="M9 14h27v9H9z" fill="#a9b2b3"/><circle cx="27" cy="18" r="14" fill="#d3d8d6"/><circle cx="27" cy="18" r="11" fill="#bec8ca"/><circle cx="31" cy="11" r="2.5" fill="#222b31"/>'
]
export function illustration(i,wedge){
  const icon=i===2&&wedge?'<path fill="#b8d3e0" d="M7 23h34v4H7zM7 20l34-8v4L7 23z"/><path d="M7 16h4v12H7zM37 7h4v21h-4z" fill="#626f78"/>':shapes[i]
  return `<svg viewBox="0 0 48 36" stroke="#52616e" stroke-width="1" fill="#536371" aria-hidden="true">${icon}</svg>`
}
