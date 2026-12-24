import { TopBar } from './components/TopBar';
import { InputPanel } from './components/InputPanel';
import { CanvasPanel } from './components/CanvasPanel';
import { SettingsModal } from './components/SettingsModal';

export function App() {
  return (
    <div className="h-screen w-screen flex flex-col bg-slate-950 text-slate-100 overflow-hidden">
      <TopBar />
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        <InputPanel />
        <CanvasPanel />
      </div>
      <SettingsModal />
    </div>
  );
}

export default App;
