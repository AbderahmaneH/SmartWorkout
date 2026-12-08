import { Footer, Nav, Page } from './components/Layout'
import { useRoute } from './lib/client'
import { Home } from './pages/Home'
import { Lab } from './pages/Lab'
import { Library } from './pages/Library'
import { Planner } from './pages/Planner'

export function App() {
  const { path } = useRoute()
  const page = path === '/plan' ? <Planner /> : path === '/lab' ? <Lab /> : path === '/exercises' ? <Library /> : <Home />
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <Nav />
      <Page>{page}</Page>
      <Footer />
    </>
  )
}
