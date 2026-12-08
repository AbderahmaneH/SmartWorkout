import type { ReactNode } from 'react'
import { href, useRoute } from '../lib/client'
import './layout.css'

export const REPO = 'https://github.com/AbderahmaneH/SmartWorkout'

export function Nav() {
  const { path } = useRoute()
  const link = (to: string, label: string) => (
    <a href={href(to)} aria-current={path === to ? 'page' : undefined}>{label}</a>
  )
  return (
    <header className="nav no-print">
      <div className="wrap nav-in">
        <a className="brand" href={href('/')} aria-label="Setlist home">
          <span className="brand-mark" aria-hidden><i /><i /><i /><i /></span>
          Setlist
        </a>
        <nav className="nav-links" aria-label="Main">
          {link('/plan', 'Planner')}
          {link('/lab', 'Lab')}
          {link('/exercises', 'Exercises')}
          <a className="nav-gh" href={REPO} target="_blank" rel="noreferrer">
            <GitHubIcon /><span>Code</span>
          </a>
        </nav>
      </div>
    </header>
  )
}

export function Footer() {
  return (
    <footer className="footer no-print">
      <div className="wrap footer-grid">
        <div>
          <h3>Setlist</h3>
          <p>
            A workout planner built on classical AI: a constraint solver for the week, search algorithms for each
            session. It started as a second-year AI project at ENSIA (Algeria) and was rebuilt from the ground up.
          </p>
          <p>Setlist gives general training guidance, not medical advice. Check with a professional if you have an injury.</p>
        </div>
        <div>
          <h3>Pages</h3>
          <ul>
            <li><a href={href('/plan')}>Build a program</a></li>
            <li><a href={href('/lab')}>Compare the algorithms</a></li>
            <li><a href={href('/exercises')}>Browse 880 exercises</a></li>
            <li><a href={REPO} target="_blank" rel="noreferrer">Source code and write-up</a></li>
          </ul>
        </div>
        <div>
          <h3>Data</h3>
          <ul>
            <li>Exercises and photos: <a href="https://github.com/yuhonas/free-exercise-db" target="_blank" rel="noreferrer">free-exercise-db</a> (public domain), re-annotated for planning</li>
            <li>Energy: 2011 Compendium of Physical Activities</li>
            <li>Volume and frequency: Schoenfeld et al. 2016, 2017</li>
          </ul>
        </div>
      </div>
    </footer>
  )
}

export function Page({ children }: { children: ReactNode }) {
  return <main id="main">{children}</main>
}

function GitHubIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  )
}
