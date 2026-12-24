import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface NotesViewProps {
  content: string;
  streaming: boolean;
}

export function NotesView({ content, streaming }: NotesViewProps) {
  return (
    <div className="markdown-body">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>
        {content || (streaming ? '_Listening and generating notes…_' : '')}
      </ReactMarkdown>
      {streaming && (
        <span className="inline-block w-2 h-4 ml-1 align-middle bg-sky-400 animate-pulse rounded-sm" />
      )}
    </div>
  );
}
