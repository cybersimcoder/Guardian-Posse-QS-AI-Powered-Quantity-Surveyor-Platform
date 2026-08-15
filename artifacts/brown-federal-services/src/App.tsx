import { Router as WouterRouter, Route, Switch } from 'wouter';
import Home from '@/pages/home';

function App() {
  return (
    <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <Switch>
        <Route path="/" component={Home} />
        <Route>
          <div className="min-h-screen bg-[#050D1A] flex items-center justify-center text-white">
            <div className="text-center">
              <p className="text-5xl font-bold text-[#1A6FD6] mb-4">404</p>
              <p className="text-gray-400">Page not found</p>
              <a href="." className="mt-4 inline-block text-[#1A6FD6] hover:underline">← Back</a>
            </div>
          </div>
        </Route>
      </Switch>
    </WouterRouter>
  );
}

export default App;
