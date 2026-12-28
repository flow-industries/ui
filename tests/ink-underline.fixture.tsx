import { type ReactNode, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { InkUnderline } from "../src/components/ui/ink-underline";

function Link({
  id,
  className = "underline",
  children,
}: {
  id: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a
      href="#here"
      data-testid={id}
      className={`decoration-[rgb(255,0,0)] ${className}`}
    >
      {children}
    </a>
  );
}

const square = (
  <svg width="16" height="16" aria-hidden="true" className="inline-block">
    <rect width="16" height="16" rx="4" />
  </svg>
);

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <InkUnderline className="w-[420px] space-y-3 p-6 text-black">
        <p className="text-3xl font-medium tracking-tighter">
          Good (<Link id="wrapped">typography, justly quiet, goes away</Link>);
          yes
        </p>
        <p className="text-sm">
          A <Link id="small">properly placed, tiny paragraph</Link>, and{" "}
          <Link id="mono" className="font-mono underline">
            query_[key].json
          </Link>
        </p>
        <p className="text-xl">
          <Link id="dotted" className="underline decoration-dotted">
            dotted glossary page
          </Link>{" "}
          <Link id="wavy" className="underline decoration-wavy">
            wavy, propperly
          </Link>
        </p>
        <p className="text-xl">
          <Link id="under">jpg</Link>{" "}
          <Link id="caps" className="uppercase tracking-widest underline">
            Jaguar, quick
          </Link>
        </p>
        <p className="text-xl">
          <Link id="mixed">
            plain <b>bold gypsy</b> {square} <code>grep</code>
          </Link>{" "}
          <Link id="ideographs">日本語の書体</Link>
        </p>
        <p className="text-xl">
          <Link
            id="thick"
            className="underline decoration-4 underline-offset-2"
          >
            my thick quay
          </Link>{" "}
          <Link id="flex" className="inline-flex items-center gap-2 underline">
            {square} flexing pigs
          </Link>
        </p>
        <p className="text-xl">
          <Link
            id="through"
            className="underline [text-decoration-skip-ink:none]"
          >
            typography
          </Link>{" "}
          <Link id="hover" className="hover:underline">
            only when hovered
          </Link>
        </p>
        <div className="origin-top-left scale-90 text-xl">
          <Link id="scaled">a scaled dialogue, say</Link>
        </div>
        <p className="text-xl">
          <Link id="double" className="underline decoration-double">
            my double
          </Link>{" "}
          <Link
            id="stretched"
            className="underline after:absolute after:content-['']"
          >
            my card
          </Link>{" "}
          <Link id="placed" className="absolute underline">
            my place
          </Link>
        </p>
      </InkUnderline>
    </StrictMode>,
  );
}
