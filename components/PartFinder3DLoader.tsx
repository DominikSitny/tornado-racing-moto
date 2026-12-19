'use client';

import dynamic from 'next/dynamic';

/** Lädt den 3D-Teilefinder nur im Browser (three.js braucht WebGL) und erst auf dieser Seite. */
const PartFinder3D = dynamic(() => import('./PartFinder3D'), {
  ssr: false,
  loading: () => <div className="bg-[#121315] h-[62dvh] lg:h-[calc(100dvh-80px)]" />,
});

export default PartFinder3D;
