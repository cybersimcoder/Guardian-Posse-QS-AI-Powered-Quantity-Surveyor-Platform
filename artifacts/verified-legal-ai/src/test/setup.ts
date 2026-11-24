import "@testing-library/jest-dom/vitest";
import { configure } from "@testing-library/react";

// FileReader and dynamic imports share CPU with the other validation jobs.
// Keep exact assertions, but do not mistake the library's default one-second
// DOM wait for a verifier refusal. Still bounded below the 30-second test limit.
configure({ asyncUtilTimeout: 10000 });
