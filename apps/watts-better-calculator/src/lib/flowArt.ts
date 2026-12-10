// Home Energy Flow artwork (from energy-flow-base.pdf), rebuilt as plain vector shapes so it scales cleanly.
// Drawn in artwork points; viewBox "68 68 476 356.8". Layers are stacked: LOWER, BATT_BEAM, tokens, UPPER, BATT_NODE.
export const ART_DEFS = `
<linearGradient id="ef-bg" gradientUnits="userSpaceOnUse" x1="0" y1="68" x2="0" y2="424.8">
<stop offset="0" stop-color="#6a3fb0"/>
<stop offset=".33" stop-color="#bc409b"/>
<stop offset=".74" stop-color="#ff874a"/>
<stop offset="1" stop-color="#ffc45e"/>
</linearGradient>
<filter id="ef-frc" x="0%" y="0%" width="100%" height="100%">
<feColorMatrix color-interpolation-filters="sRGB" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 1 0" />
</filter>
<mask id="ef-m8">
<g filter="url(#ef-frc)">
<rect x="-61.2" y="-79.2" width="734.4" height="950.4" fill="#000000" fill-opacity="0.5" />
</g>
</mask>
<clipPath id="ef-c20">
<path d="M 2 1 L 55 1 L 55 10 L 2 10Z" />
</clipPath>
<clipPath id="ef-c21">
<path d="M 74.8 -15.5 C 74.8 10.35 53.85 31.3 28 31.3 C 2.15 31.3 -18.8 10.35 -18.8 -15.5 C -18.8 -41.35 2.15 -62.3 28 -62.3 C 53.85 -62.3 74.8 -41.35 74.8 -15.5Z" />
</clipPath>
<clipPath id="ef-c22">
<path d="M 1 1 L 56 1 L 56 10 L 1 10Z" />
</clipPath>
<clipPath id="ef-c23">
<path d="M 74.8 -15.5 C 74.8 10.35 53.85 31.3 28 31.3 C 2.15 31.3 -18.8 10.35 -18.8 -15.5 C -18.8 -41.35 2.15 -62.3 28 -62.3 C 53.85 -62.3 74.8 -41.35 74.8 -15.5Z" />
</clipPath>
<clipPath id="ef-c24">
<rect x="0" y="0" width="57" height="11" />
</clipPath>
<g id="ef-s53" clip-path="url(#ef-c24)">
<g clip-path="url(#ef-c20)">
<g clip-path="url(#ef-c21)">
<path fill="#000000" d="M 2.21 1.95 L 2.21 9.09 M 8.17 1.95 L 8.17 9.09 M 14.12 1.95 L 14.12 9.09 M 20.07 1.95 L 20.07 9.09 M 26.02 1.95 L 26.02 9.09 M 31.96 1.95 L 31.96 9.09 M 37.92 1.95 L 37.92 9.09 M 43.87 1.95 L 43.87 9.09 M 49.82 1.95 L 49.82 9.09 M 54.97 1.95 L 54.97 9.09" />
</g>
</g>
<g clip-path="url(#ef-c22)">
<g clip-path="url(#ef-c23)">
<path fill="none" stroke-width="2" stroke="#2a1740" stroke-miterlimit="4" d="M 535 494 L 535 512 M 550 494 L 550 512 M 565 494 L 565 512 M 580 494 L 580 512 M 595 494 L 595 512 M 610 494 L 610 512 M 625 494 L 625 512 M 640 494 L 640 512 M 655 494 L 655 512 M 668 494 L 668 512" transform="matrix(.396667 0 0 .396667 -210 -194)" />
</g>
</g>
</g>
<clipPath id="ef-hub">
<circle cx="306" cy="246.5" r="46.8"/>
</clipPath>
<linearGradient id="ef-sky" gradientUnits="userSpaceOnUse" x1="0" y1="199.7" x2="0" y2="293.3">
<stop offset="0" stop-color="#a3d9ee"/>
<stop offset=".5" stop-color="#cddfdb"/>
<stop offset="1" stop-color="#fbe5c6"/>
</linearGradient>
<g id="ef-leaf">
<g transform="translate(0 6)" opacity=".35" fill="#2a1c42" stroke="#2a1c42" stroke-width="4" stroke-linejoin="miter" stroke-miterlimit="10">
<path d="M78.7 784.4 77.2 783.9 75 784 68.3 786.7 60.9 790.4 55.5 793.8 48.5 799.3 41.1 806.7 36.2 813.1 29.6 824.9 25.6 837 25.6 839.8 24.9 841 24.9 855 26.6 858.8 27.9 859.2 29.6 858.3 30.8 856.3 30.8 854.8 32.1 850.8 36 843 40.7 836.3 49.8 827.2 60.6 819.8 72.3 814.6 78.2 813.1 80.8 811.4 81.3 810.4 81.3 792.6 80.6 791.4 80.6 788.6 79.9 787.4 79.9 786Z"/>
<path d="M126 851.9 124 849.6 117.3 845.9 105.2 841.2 100.8 840.8 98.8 842.7 93.7 849.6 86.7 856.6 76.6 864 64.1 869.9 56.7 871.9 54.3 871.9 52.7 872.6 40.2 872.8 38.9 873.6 38.5 875.6 40 877.3 46.1 880.3 52.2 882.4 59.7 883.9 74.7 883.9 85.6 881.7 95.1 878.3 102.5 874.6 109.9 869.9 114.2 866.4 123.7 857 126 853.4Z"/>
<path d="M109.7 812.6 107.5 811.4 100.6 811.4 98.1 810.8 96.4 811.4 88.7 811.4 87 812.1 80.4 812.9 73 815 66.3 817.6 54.9 824 47.8 829.6 43.7 833.6 36.8 842.7 31.6 853.8 31.6 855.3 30.3 859.2 30.3 861.3 29.6 862.5 29.6 867.6 30.1 868.6 32.6 870.3 39.5 871.8 53.8 871.8 60.7 870.3 66.8 868.2 75.5 863.9 85.3 857 93.4 848.9 96.9 844.5 103 835.1 107.5 825.4 109.5 819.3 109.5 817.8 110.2 816.6 110.2 813.6Z"/>
</g>
<g stroke="#2a1640" stroke-width="4" stroke-linejoin="miter" stroke-miterlimit="10">
<path d="M78.7 784.4 77.2 783.9 75 784 68.3 786.7 60.9 790.4 55.5 793.8 48.5 799.3 41.1 806.7 36.2 813.1 29.6 824.9 25.6 837 25.6 839.8 24.9 841 24.9 855 26.6 858.8 27.9 859.2 29.6 858.3 30.8 856.3 30.8 854.8 32.1 850.8 36 843 40.7 836.3 49.8 827.2 60.6 819.8 72.3 814.6 78.2 813.1 80.8 811.4 81.3 810.4 81.3 792.6 80.6 791.4 80.6 788.6 79.9 787.4 79.9 786Z" fill="#2e7a53"/>
<path d="M126 851.9 124 849.6 117.3 845.9 105.2 841.2 100.8 840.8 98.8 842.7 93.7 849.6 86.7 856.6 76.6 864 64.1 869.9 56.7 871.9 54.3 871.9 52.7 872.6 40.2 872.8 38.9 873.6 38.5 875.6 40 877.3 46.1 880.3 52.2 882.4 59.7 883.9 74.7 883.9 85.6 881.7 95.1 878.3 102.5 874.6 109.9 869.9 114.2 866.4 123.7 857 126 853.4Z" fill="#6cc08a"/>
<path d="M109.7 812.6 107.5 811.4 100.6 811.4 98.1 810.8 96.4 811.4 88.7 811.4 87 812.1 80.4 812.9 73 815 66.3 817.6 54.9 824 47.8 829.6 43.7 833.6 36.8 842.7 31.6 853.8 31.6 855.3 30.3 859.2 30.3 861.3 29.6 862.5 29.6 867.6 30.1 868.6 32.6 870.3 39.5 871.8 53.8 871.8 60.7 870.3 66.8 868.2 75.5 863.9 85.3 857 93.4 848.9 96.9 844.5 103 835.1 107.5 825.4 109.5 819.3 109.5 817.8 110.2 816.6 110.2 813.6Z" fill="#4f9a5a"/>
</g>
</g>
`;
export const ART_LOWER = `
<rect x="68" y="68" width="476" height="356.8" fill="url(#ef-bg)"/>
<g transform="matrix(.396667 0 0 .396667 68 68)">
<circle cx="600" cy="456" r="267" fill="#2a1c42" opacity=".35"/>
<circle cx="600" cy="450" r="265" fill="#ffd2a1" stroke="#2a1640" stroke-width="4"/>
</g>
<path fill="#ffe6c2" stroke-width="4" stroke="#2a1740" stroke-miterlimit="4" d="M 824 450 C 824 573.72 723.72 674 600 674 C 476.28 674 376 573.72 376 450 C 376 326.28 476.28 226 600 226 C 723.72 226 824 326.28 824 450Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<g transform="matrix(.396667 0 0 .396667 68 68)">
<use href="#ef-leaf"/>
<use href="#ef-leaf" transform="translate(1200 0) scale(-1 1)"/>
<rect x="556" y="96" width="88" height="240" rx="10" fill="#2a1c42" stroke="#2a1c42" stroke-width="4" opacity=".35"/>
<rect x="556" y="90" width="88" height="240" rx="10" fill="#3ba55d" stroke="#2a1640" stroke-width="4"/>
<rect x="120" y="414" width="340" height="84" rx="10" fill="#2a1c42" stroke="#2a1c42" stroke-width="4" opacity=".35"/>
<rect x="120" y="408" width="340" height="84" rx="10" fill="#f4a21c" stroke="#2a1640" stroke-width="4"/>
<rect x="740" y="414" width="340" height="84" rx="10" fill="#2a1c42" stroke="#2a1c42" stroke-width="4" opacity=".35"/>
<rect x="740" y="408" width="340" height="84" rx="10" fill="#8b53d6" stroke="#2a1640" stroke-width="4"/>
</g>
<path fill="#fff3dc" d="M 295.69 198.9 L 316.31 198.9 L 316.31 103.7 L 295.69 103.7Z" />
<path fill="none" stroke-width="3" stroke="#2a1740" stroke-miterlimit="4" d="M 574 90 L 626 90 L 626 330 L 574 330Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#fff3dc" d="M 115.6 256.02 L 250.46 256.02 L 250.46 236.98 L 115.6 236.98Z" />
<path fill="none" stroke-width="3" stroke="#2a1740" stroke-miterlimit="4" d="M 120 426 L 460 426 L 460 474 L 120 474Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#fff3dc" d="M 361.54 256.02 L 496.4 256.02 L 496.4 236.98 L 361.54 236.98Z" />
<path fill="none" stroke-width="3" stroke="#2a1740" stroke-miterlimit="4" d="M 740 426 L 1080 426 L 1080 474 L 740 474Z" transform="matrix(.396667 0 0 .396667 68 68)" />

`;
export const ART_BATT_BEAM = `
<g transform="matrix(.396667 0 0 .396667 68 68)">
<rect x="556" y="576" width="88" height="240" rx="10" fill="#2a1c42" stroke="#2a1c42" stroke-width="4" opacity=".35"/>
<rect x="556" y="570" width="88" height="240" rx="10" fill="#e5494d" stroke="#2a1640" stroke-width="4"/>
</g>
<path fill="#fff3dc" d="M 295.69 389.3 L 316.31 389.3 L 316.31 294.1 L 295.69 294.1Z" />
<path fill="none" stroke-width="3" stroke="#2a1740" stroke-miterlimit="4" d="M 574 570 L 626 570 L 626 810 L 574 810Z" transform="matrix(.396667 0 0 .396667 68 68)" />

`;
export const ART_UPPER = `
<g transform="matrix(.396667 0 0 .396667 68 68)">
<circle cx="600" cy="96" r="74" fill="#2a1c42" opacity=".35"/>
<circle cx="600" cy="90" r="72" fill="#3ba55d" stroke="#2a1640" stroke-width="4"/>
</g>
<path fill="#fff3dc" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M 54 -.00197 C 54 29.83 29.82 54 0 54 C -29.82 54 -54 29.83 -54 -.00197 C -54 -29.82 -29.82 -54 0 -54 C 29.82 -54 54 -29.82 54 -.00197Z" transform="matrix(.396667 0 0 .396667 306 103.7)" />
<path fill="#ffc93c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M 11 .001087 C 11 6.08 6.08 11 0 11 C -6.08 11 -11 6.08 -11 .001087 C -11 -6.07 -6.08 -11 0 -11 C 6.08 -11 11 -6.07 11 .001087Z" transform="matrix(.396667 0 0 .396667 306 96.96)" />
<path fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M 0 -16 L 0 -22" transform="matrix(.396667 0 0 .396667 306 96.96)" />
<path fill="#000000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M .000769 -16 L .000769 -22" transform="matrix(.280486 .280486 -.280486 .280486 306 96.96)" />
<path fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M .001087 -16 L .001087 -22" transform="matrix(0 .396667 -.396667 0 306 96.96)" />
<path fill="#000000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M .000769 -16 L .000769 -22.01" transform="matrix(-.280486 .280486 -.280486 -.280486 306 96.96)" />
<path fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M 0 -16 L 0 -22" transform="matrix(-.396667 0 0 -.396667 306 96.96)" />
<path fill="#000000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M -.000769 -16 L -.000769 -22.01" transform="matrix(-.280486 -.280486 .280486 -.280486 306 96.96)" />
<path fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M -.001087 -16 L -.001087 -22" transform="matrix(0 -.396667 .396667 0 306 96.96)" />
<path fill="#000000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M -.000769 -16 L -.000769 -22" transform="matrix(.280486 -.280486 .280486 .280486 306 96.96)" />
<path fill="#2f5fc4" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M -30 32 L -18 8 L 18 8 L 30 32Z" transform="matrix(.396667 0 0 .396667 306 103.7)" />
<path fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="#a9c4ff" stroke-miterlimit="10" d="M -24 20 L 24 20 M -6 8 L -9 32 M 6 8 L 9 32" transform="matrix(.396667 0 0 .396667 306 103.7)" />
<g transform="matrix(.396667 0 0 .396667 68 68)">
<circle cx="120" cy="456" r="74" fill="#2a1c42" opacity=".35"/>
<circle cx="120" cy="450" r="72" fill="#f4a21c" stroke="#2a1640" stroke-width="4"/>
</g>
<path fill="#fff3dc" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M 54 0 C 54 29.82 29.82 54 .003939 54 C -29.82 54 -54 29.82 -54 0 C -54 -29.82 -29.82 -54 .003939 -54 C 29.82 -54 54 -29.82 54 0Z" transform="matrix(.396667 0 0 .396667 115.6 246.5)" />
<path fill="#6b5a7a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M -7 -28 L -5 -28 C -3.9 -28 -3 -27.1 -3 -26 L -3 -12 C -3 -10.89 -3.9 -10 -5 -10 L -7 -10 C -8.1 -10 -9 -10.89 -9 -12 L -9 -26 C -9 -27.1 -8.1 -28 -7 -28Z" transform="matrix(.396667 0 0 .396667 115.6 246.5)" />
<path fill="#6b5a7a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M 5 -28 L 7 -28 C 8.11 -28 9 -27.1 9 -26 L 9 -12 C 9 -10.89 8.11 -10 7 -10 L 5 -10 C 3.89 -10 3 -10.89 3 -12 L 3 -26 C 3 -27.1 3.89 -28 5 -28Z" transform="matrix(.396667 0 0 .396667 115.6 246.5)" />
<path fill="#f4a21d" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M -9 -10 L 9 -10 C 13.97 -10 18 -5.97 18 -1 L 18 11 C 18 15.97 13.97 20 9 20 L -9 20 C -13.97 20 -18 15.97 -18 11 L -18 -1 C -18 -5.97 -13.97 -10 -9 -10Z" transform="matrix(.396667 0 0 .396667 115.6 246.5)" />
<path fill="none" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M .003939 20 L .003939 32" transform="matrix(.396667 0 0 .396667 115.6 246.5)" />
<g transform="matrix(.396667 0 0 .396667 68 68)">
<circle cx="1080" cy="456" r="74" fill="#2a1c42" opacity=".35"/>
<circle cx="1080" cy="450" r="72" fill="#8b53d6" stroke="#2a1640" stroke-width="4"/>
</g>
<path fill="#fff3dc" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M 54 0 C 54 29.82 29.82 54 -.003939 54 C -29.82 54 -54 29.82 -54 0 C -54 -29.82 -29.82 -54 -.003939 -54 C 29.82 -54 54 -29.82 54 0Z" transform="matrix(.396667 0 0 .396667 496.4 246.5)" />
<path fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M -20 32 L -4 -30 M 20 32 L 4 -30 M -4 -30 L 4 -30" transform="matrix(.396667 0 0 .396667 496.4 246.5)" />
<path fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M -27 -18 L 27 -18 M -21 -4 L 21 -4" transform="matrix(.396667 0 0 .396667 496.4 246.5)" />
<path fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M -15 -4 L 11 18 M 15 -4 L -11 18 M -17 18 L 17 18" transform="matrix(.396667 0 0 .396667 496.4 246.5)" />
<g transform="matrix(.396667 0 0 .396667 68 68)">
<circle cx="600" cy="456" r="152" fill="#2a1c42" opacity=".35"/>
<circle cx="600" cy="450" r="150" fill="#fff3dc" stroke="#2a1640" stroke-width="4"/>
</g>
<path fill="none" stroke-width="10" stroke="#2a1740" stroke-dasharray="3 33.13" stroke-dashoffset="1.5" stroke-miterlimit="4" d="M 738 450 C 738 526.21 676.21 588 600 588 C 523.79 588 462 526.21 462 450 C 462 373.79 523.79 312 600 312 C 676.21 312 738 373.79 738 450Z" transform="matrix(0 -.396667 .396667 0 127.5 484.5)" />
<path fill="none" stroke-width="18" stroke="#2a1740" stroke-dasharray="4 212.8" stroke-dashoffset="2" stroke-miterlimit="4" d="M 738 450 C 738 526.21 676.21 588 600 588 C 523.79 588 462 526.21 462 450 C 462 373.79 523.79 312 600 312 C 676.21 312 738 373.79 738 450Z" transform="matrix(0 -.396667 .396667 0 127.5 484.5)" />
<path fill="#f1d9a6" stroke-width="3" stroke="#2a1740" stroke-miterlimit="4" d="M 724 450 C 724 518.48 668.48 574 600 574 C 531.52 574 476 518.48 476 450 C 476 381.52 531.52 326 600 326 C 668.48 326 724 381.52 724 450Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<g clip-path="url(#ef-hub)">
<path fill="url(#ef-sky)" d="M 259.2 199.7 L 259.2 293.3 L 352.8 293.3 L 352.8 199.7Z" />
<path fill="#ffd36a" d="M 286.96 219.53 C 286.96 224.79 282.7 229.05 277.44 229.05 C 272.18 229.05 267.92 224.79 267.92 219.53 C 267.92 214.27 272.18 210.01 277.44 210.01 C 282.7 210.01 286.96 214.27 286.96 219.53Z" />
<path fill="none" stroke-width="3" stroke="#2a1740" stroke-miterlimit="4" d="M 552 382 C 552 395.26 541.26 406 528 406 C 514.75 406 504 395.26 504 382 C 504 368.75 514.75 358 528 358 C 541.26 358 552 368.75 552 382Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#6cc3a0" d="M 254.43 266.33 C 267.66 256.29 280.88 254.96 294.1 262.37 C 307.32 269.77 321.87 268.98 337.73 259.99 C 353.6 251 360.21 251.79 357.57 262.37 L 357.57 298.07 L 254.43 298.07Z" />
<path fill="none" stroke-width="3" stroke="#2a1740" stroke-miterlimit="4" d="M 470 500 C 503.34 474.67 536.67 471.33 570 490 C 603.33 508.66 640 506.66 680 484 C 720 461.33 736.67 463.33 730 490 L 730 580 L 470 580Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#5fae5a" d="M 254.43 299.65 L 357.57 299.65 L 357.57 271.89 L 254.43 271.89Z" />
<path fill="none" stroke-width="3" stroke="#2a1740" stroke-miterlimit="4" d="M 470 514 L 730 514 L 730 584 L 470 584Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#8a7aa8" d="M 274.27 271.89 L 337.73 271.89 L 337.73 263.16 L 274.27 263.16Z" />
<path fill="none" stroke-width="3" stroke="#2a1740" stroke-miterlimit="4" d="M 520 492 L 680 492 L 680 514 L 520 514Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<g xmlns:xlink="http://www.w3.org/1999/xlink" mask="url(#ef-m8)">
<use xlink:href="#ef-s53" transform="matrix(1 0 0 1 278 262)" />
</g>
<path fill="#b9a8e8" d="M 274.27 263.16 L 337.73 263.16 L 337.73 235.39 L 274.27 235.39Z" />
<path fill="none" stroke-width="4" stroke="#2a1740" stroke-miterlimit="4" d="M 520 422 L 680 422 L 680 492 L 520 492Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#3c6ee0" d="M 267.92 236.19 L 288.55 215.56 L 323.45 215.56 L 344.08 236.19Z" />
<path fill="none" stroke-width="4" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M 504 424 L 556 372 L 644 372 L 696 424Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#1f3f95" d="M 293.3 230.63 L 296.88 219.53 L 315.12 219.53 L 318.7 230.63Z" />
<path fill="none" stroke-width="3" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M 568 410 L 577 382 L 623 382 L 632 410Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="none" stroke-width="2" stroke="#8fb4ff" stroke-miterlimit="4" d="M 572 399 L 628 399 M 575 390 L 625 390 M 600 382 L 600 410" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#6f95ee" d="M 321.87 236.19 L 333.77 224.29 L 345.67 236.19Z" />
<path fill="none" stroke-width="4" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M 640 424 L 670 394 L 700 424Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#ffc93c" d="M 336.54 221.91 C 336.54 223 335.3 223.89 333.77 223.89 C 332.23 223.89 330.99 223 330.99 221.91 C 330.99 220.81 332.23 219.92 333.77 219.92 C 335.3 219.92 336.54 220.81 336.54 221.91Z" />
<path fill="none" stroke-width="2" stroke="#2a1740" stroke-miterlimit="4" d="M 677 388 C 677 390.77 673.87 393 670 393 C 666.14 393 663 390.77 663 388 C 663 385.24 666.14 383 670 383 C 673.87 383 677 385.24 677 388Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#ffc93c" d="M 337.54 220.32 C 337.54 221.09 336.91 221.71 336.15 221.71 C 335.38 221.71 334.76 221.09 334.76 220.32 C 334.76 219.55 335.38 218.93 336.15 218.93 C 336.91 218.93 337.54 219.55 337.54 220.32Z" />
<path fill="none" stroke-width="2" stroke="#2a1740" stroke-miterlimit="4" d="M 679.5 384 C 679.5 385.93 677.93 387.5 676 387.5 C 674.06 387.5 672.5 385.93 672.5 384 C 672.5 382.07 674.06 380.5 676 380.5 C 677.93 380.5 679.5 382.07 679.5 384Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#ffb347" d="M 324.25 256.02 L 335.35 256.02 L 335.35 242.54 L 324.25 242.54Z" />
<path fill="none" stroke-width="3" stroke="#2a1740" stroke-miterlimit="4" d="M 646 440 L 674 440 L 674 474 L 646 474Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#000000" d="M 327.02 242.54 L 327.02 256.02 M 329.8 242.54 L 329.8 256.02 M 332.58 242.54 L 332.58 256.02" />
<path fill="none" stroke-width="2" stroke="#2a1740" stroke-miterlimit="4" d="M 653 440 L 653 474 M 660 440 L 660 474 M 667 440 L 667 474" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#4b7be0" d="M 321.87 243.33 L 337.73 243.33 L 336.15 238.96 L 323.45 238.96Z" />
<path fill="none" stroke-width="3" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M 640 442 L 680 442 L 676 431 L 644 431Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#ffffff" d="M 283.39 245.71 L 288.95 245.71 C 290.04 245.71 290.93 246.59 290.93 247.69 L 290.93 259.59 C 290.93 260.68 290.04 261.57 288.95 261.57 L 283.39 261.57 C 282.29 261.57 281.41 260.68 281.41 259.59 L 281.41 247.69 C 281.41 246.59 282.29 245.71 283.39 245.71Z" />
<path fill="none" stroke-width="3" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M 543 448 L 557 448 C 559.76 448 562 450.24 562 453 L 562 483 C 562 485.76 559.76 488 557 488 L 543 488 C 540.23 488 538 485.76 538 483 L 538 453 C 538 450.24 540.23 448 543 448Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#ffffff" d="M 294.5 245.71 L 300.05 245.71 C 301.14 245.71 302.04 246.59 302.04 247.69 L 302.04 259.59 C 302.04 260.68 301.14 261.57 300.05 261.57 L 294.5 261.57 C 293.4 261.57 292.51 260.68 292.51 259.59 L 292.51 247.69 C 292.51 246.59 293.4 245.71 294.5 245.71Z" />
<path fill="none" stroke-width="3" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M 571 448 L 585 448 C 587.76 448 590 450.24 590 453 L 590 483 C 590 485.76 587.76 488 585 488 L 571 488 C 568.24 488 566 485.76 566 483 L 566 453 C 566 450.24 568.24 448 571 448Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#ffffff" d="M 305.6 245.71 L 311.16 245.71 C 312.25 245.71 313.14 246.59 313.14 247.69 L 313.14 259.59 C 313.14 260.68 312.25 261.57 311.16 261.57 L 305.6 261.57 C 304.51 261.57 303.62 260.68 303.62 259.59 L 303.62 247.69 C 303.62 246.59 304.51 245.71 305.6 245.71Z" />
<path fill="none" stroke-width="3" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M 599 448 L 613 448 C 615.77 448 618 450.24 618 453 L 618 483 C 618 485.76 615.77 488 613 488 L 599 488 C 596.24 488 594 485.76 594 483 L 594 453 C 594 450.24 596.24 448 599 448Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#ffc93c" d="M 287.06 249 L 284.56 253.64 L 286.17 253.64 L 285.27 257.57 L 287.95 252.57 L 286.34 252.57Z" />
<path fill="none" stroke-width="5" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M 5 -25.99 L -9.01 .003501 L .007668 .003501 L -5 22 L 10.01 -5.99 L .992437 -5.99Z" transform="matrix(.1785 0 0 .1785 286.17 253.64)" />
<path fill="#ffc93c" d="M 298.16 249 L 295.67 253.64 L 297.27 253.64 L 296.38 257.57 L 299.06 252.57 L 297.45 252.57Z" />
<path fill="none" stroke-width="5" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M 4.99 -25.99 L -8.99 .003501 L .00021 .003501 L -4.99 22 L 10 -5.99 L 1.01 -5.99Z" transform="matrix(.1785 0 0 .1785 297.27 253.64)" />
<path fill="#ffc93c" d="M 309.27 249 L 306.77 253.64 L 308.38 253.64 L 307.49 257.57 L 310.16 252.57 L 308.56 252.57Z" />
<path fill="none" stroke-width="5" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M 5.01 -25.99 L -9 .003501 L -.006127 .003501 L -5 22 L 9.99 -5.99 L 1 -5.99Z" transform="matrix(.1785 0 0 .1785 308.38 253.64)" />
<path fill="none" stroke-width="3" stroke="#2f7a52" stroke-miterlimit="4" d="M 572 548 L 572 530" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#c05ad0" d="M 297.67 276.65 C 297.67 278.18 296.43 279.42 294.89 279.42 C 293.36 279.42 292.12 278.18 292.12 276.65 C 292.12 275.11 293.36 273.87 294.89 273.87 C 296.43 273.87 297.67 275.11 297.67 276.65Z" />
<path fill="none" stroke-width="2" stroke="#2a1740" stroke-miterlimit="4" d="M 579 526 C 579 529.86 575.86 533 572 533 C 568.13 533 565 529.86 565 526 C 565 522.13 568.13 519 572 519 C 575.86 519 579 522.13 579 526Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#ffd36a" d="M 296.08 276.65 C 296.08 277.3 295.55 277.84 294.89 277.84 C 294.23 277.84 293.7 277.3 293.7 276.65 C 293.7 275.99 294.23 275.46 294.89 275.46 C 295.55 275.46 296.08 275.99 296.08 276.65Z" />
<path fill="none" stroke-width="2" stroke="#2a1740" stroke-miterlimit="4" d="M 575 526 C 575 527.66 573.66 529 572 529 C 570.34 529 569 527.66 569 526 C 569 524.34 570.34 523 572 523 C 573.66 523 575 524.34 575 526Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="none" stroke-width="3" stroke="#2f7a52" stroke-miterlimit="4" d="M 646 552 L 646 536" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#ff7aa8" d="M 327.02 279.03 C 327.02 280.56 325.78 281.8 324.25 281.8 C 322.71 281.8 321.47 280.56 321.47 279.03 C 321.47 277.49 322.71 276.25 324.25 276.25 C 325.78 276.25 327.02 277.49 327.02 279.03Z" />
<path fill="none" stroke-width="2" stroke="#2a1740" stroke-miterlimit="4" d="M 653 532 C 653 535.86 649.87 539 646 539 C 642.14 539 639 535.86 639 532 C 639 528.13 642.14 525 646 525 C 649.87 525 653 528.13 653 532Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#ffd36a" d="M 325.44 279.03 C 325.44 279.68 324.9 280.21 324.25 280.21 C 323.59 280.21 323.05 279.68 323.05 279.03 C 323.05 278.37 323.59 277.84 324.25 277.84 C 324.9 277.84 325.44 278.37 325.44 279.03Z" />
<path fill="none" stroke-width="2" stroke="#2a1740" stroke-miterlimit="4" d="M 649 532 C 649 533.66 647.65 535 646 535 C 644.34 535 643 533.66 643 532 C 643 530.35 644.34 529 646 529 C 647.65 529 649 530.35 649 532Z" transform="matrix(.396667 0 0 .396667 68 68)" />
</g>
<path fill="none" stroke-width="4" stroke="#2a1740" stroke-miterlimit="4" d="M 718 450 C 718 515.17 665.17 568 600 568 C 534.83 568 482 515.17 482 450 C 482 384.83 534.83 332 600 332 C 665.17 332 718 384.83 718 450Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#3aa55d" stroke-width="3" stroke="#2a1740" stroke-miterlimit="4" d="M 610 300 C 610 305.52 605.52 310 600 310 C 594.48 310 590 305.52 590 300 C 590 294.48 594.48 290 600 290 C 605.52 290 610 294.48 610 300Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#f4a21d" stroke-width="3" stroke="#2a1740" stroke-miterlimit="4" d="M 460 450 C 460 455.52 455.52 460 450 460 C 444.48 460 440 455.52 440 450 C 440 444.48 444.48 440 450 440 C 455.52 440 460 444.48 460 450Z" transform="matrix(.396667 0 0 .396667 68 68)" />
<path fill="#8b52d6" stroke-width="3" stroke="#2a1740" stroke-miterlimit="4" d="M 760 450 C 760 455.52 755.52 460 750 460 C 744.48 460 740 455.52 740 450 C 740 444.48 744.48 440 750 440 C 755.52 440 760 444.48 760 450Z" transform="matrix(.396667 0 0 .396667 68 68)" />

`;
export const ART_BATT_NODE = `
<g transform="matrix(.396667 0 0 .396667 68 68)">
<circle cx="600" cy="816" r="74" fill="#2a1c42" opacity=".35"/>
<circle cx="600" cy="810" r="72" fill="#e5494d" stroke="#2a1640" stroke-width="4"/>
</g>
<path fill="#fff3dc" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M 54 .00197 C 54 29.82 29.82 54 0 54 C -29.82 54 -54 29.82 -54 .00197 C -54 -29.83 -29.82 -54 0 -54 C 29.82 -54 54 -29.83 54 .00197Z" transform="matrix(.396667 0 0 .396667 306 389.3)" />
<path fill="#2a1740" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M -7 -38 L 7 -38 C 8.1 -38 9 -37.1 9 -36 L 9 -31 C 9 -29.9 8.1 -29 7 -29 L -7 -29 C -8.1 -29 -9 -29.9 -9 -31 L -9 -36 C -9 -37.1 -8.1 -38 -7 -38Z" transform="matrix(.396667 0 0 .396667 306 389.3)" />
<path fill="#ffffff" d="M 300.45 377.4 L 311.55 377.4 C 313.3 377.4 314.73 378.82 314.73 380.57 L 314.73 398.03 C 314.73 399.78 313.3 401.2 311.55 401.2 L 300.45 401.2 C 298.7 401.2 297.27 399.78 297.27 398.03 L 297.27 380.57 C 297.27 378.82 298.7 377.4 300.45 377.4Z" />
<path fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M -14 -30 L 14 -30 C 18.42 -30 22 -26.42 22 -22 L 22 22 C 22 26.41 18.42 30 14 30 L -14 30 C -18.42 30 -22 26.41 -22 22 L -22 -22 C -22 -26.42 -18.42 -30 -14 -30Z" transform="matrix(.396667 0 0 .396667 306 389.3)" />
<path fill="#ffc93c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke="#2a1740" stroke-miterlimit="10" d="M 5 -24 L -9 2 L 0 2 L -5 24 L 10 -4 L 1 -4Z" transform="matrix(.396667 0 0 .396667 306 389.3)" />
<path fill="#e5484d" stroke-width="3" stroke="#2a1740" stroke-miterlimit="4" d="M 610 600 C 610 605.52 605.52 610 600 610 C 594.48 610 590 605.52 590 600 C 590 594.48 594.48 590 600 590 C 605.52 590 610 594.48 610 600Z" transform="matrix(.396667 0 0 .396667 68 68)" />

`;
