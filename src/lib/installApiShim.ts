// Side-effect module: imported first in main.tsx so the shim is in place
// before any other module issues a request at import time.
import { installApiFetchShim } from './apiFetchShim';

installApiFetchShim();
