'use client';
/** A full reload brings back everything saved. Resetting in place would show the data from when the page was first opened. */
export default function ErrorPage() {
  return (
    <main id="main" className="content">
      <h1>The page couldn’t load.</h1>
      <p>Your work is saved. Reload to continue.</p>
      <button className="button primary" onClick={() => location.reload()}>
        Reload
      </button>
    </main>
  );
}
