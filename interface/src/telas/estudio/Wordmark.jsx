// Keep the wordmark continuous so text selection and the accessible name stay intact.
export default function Wordmark({ className }) {
  return <span className={className}>Frame<span className="st-wordmark-accent">Anything</span></span>;
}
