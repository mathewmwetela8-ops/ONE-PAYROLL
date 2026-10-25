// React is loaded from cdnjs as a global; this module hands it to the bundle.
/* eslint-disable @typescript-eslint/no-explicit-any */
const R = (window as any).React;
export default R;
export const { useState, useEffect, useMemo, useRef, useCallback, Fragment } = R;
