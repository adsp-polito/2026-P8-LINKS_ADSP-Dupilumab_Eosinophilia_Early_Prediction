import React from 'react'

export function Icon({ name, size = 20 }) {
  const paths = {
    stock: 'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
    people: 'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Zm4-3a3.5 3.5 0 0 1 0 7m1 3a5 5 0 0 1 5 5v2',
    clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
    warning: 'M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3ZM12 9v5m0 3h.01',
    doctor: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z',
    manager: 'M12 2v20M17 7c-1-3-10-3-10 1 0 5 10 3 10 8 0 4-9 4-10 1',
    login: 'M14 4h6v16h-6M3 12h12m-5-5 5 5-5 5',
    back: 'M20 12H4m7-7-7 7 7 7',
    plus: 'M12 4v16M4 12h16',
    pulse: 'M2 12h5l3-7 4 14 3-7h5',
    arrow: 'M5 12h14m-6-6 6 6-6 6',
    sheet: 'M7 3h7l4 4v14H6V3h1Zm7 0v5h4M9 12h6m-6 4h6',
    pencil: 'M4 16 16.5 3.5a2.83 2.83 0 0 1 4 4L8 20l-5 1Z M14 6l4 4',
    trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
    close: 'M6 6l12 12M18 6 6 18',
    check: 'm5 12 4 4L19 6',
  }
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path pathLength="1" d={paths[name]} /></svg>
}
