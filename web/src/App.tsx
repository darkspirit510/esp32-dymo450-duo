interface AppProps {
  version: string;
}

export function App({ version }: AppProps) {
  return (
    <main>
      <h1>DYMO Label Designer</h1>
      <p>Version {version}</p>
    </main>
  );
}
