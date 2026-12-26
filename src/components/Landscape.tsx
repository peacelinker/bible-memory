export default function Landscape() {
  return (
    <svg
      className="landscape"
      viewBox="0 0 560 280"
      aria-hidden="true"
      fill="none"
    >
      <circle cx="351" cy="146" r="114" fill="#ffdc50" />
      <circle cx="351" cy="146" r="87" fill="#ffe77b" />
      <g fill="#fff6bc">
        <path d="M385 108h154a28 28 0 0 0-34-18c-13-51-77-43-86-3q-23-6-34 21M99 135h119q-3-17-24-17c-6-33-56-37-63-4q-24-1-32 21" />
      </g>
      <path d="M70 229Q172 151 295 190T560 145V280H55Z" fill="#f6ba11" />
      <path d="M105 280Q223 184 355 216T560 179V280" fill="#eaa311" />
      <path d="M215 280Q400 259 472 226T560 213V280" fill="#d8890a" />
      <g fill="#ad6a10">
        <path d="M504 217q-12-81 7-82t5 79M519 213q2-53 13-54t-3 52M147 200q-9-44 0-44t7 41" />
      </g>
      <ellipse
        cx="326"
        cy="248"
        rx="156"
        ry="13"
        fill="#b86f0d"
        opacity=".45"
      />
      <g
        stroke="#754116"
        strokeWidth="2.6"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path
          d="M160 199L219 111L333 126L445 109L498 199L337 242Q327 257 313 243Z"
          fill="#92501c"
        />
        <path
          d="M170 194L222 106L331 125L442 102L488 192V200L333 236Q325 246 315 236L170 201Z"
          fill="#ffde89"
        />
        <path
          d="M175 188L222 102Q287 99 330 130Q371 97 438 99L483 188V197L326 234L175 196Z"
          fill="#fff2ca"
        />
        <path
          d="M179 189L226 89Q285 79 330 130Q374 79 433 86L478 188Q382 180 325 232Q294 197 179 189Z"
          fill="white"
        />
        <path
          d="M330 130L325 231M205 167Q270 165 308 200M212 150Q269 148 308 182M220 133Q270 131 309 164M226 116Q279 114 310 148M350 195Q383 166 453 162M350 178Q389 145 446 145M350 161Q389 127 439 128M350 144Q387 110 432 110"
          stroke="#e5c77e"
        />
        <path d="M330 130L325 231" />
        <path d="M268 203L253 241L272 235L284 251L293 213Z" fill="#d8552b" />
      </g>
      <g stroke="#87500e" strokeWidth="2.6" strokeLinecap="round">
        <path d="M239 54q12 0 18 9q3-14 15-17M274 71q7 0 11 6q0-9 9-11M391 49q8-3 14 3q0-8 7-11" />
      </g>
      <g fill="white">
        {[
          [196, 78, 8],
          [326, 45, 11],
          [480, 132, 9],
          [373, 77, 6],
          [130, 72, 5],
          [462, 32, 5],
        ].map(([x, y, s]) => (
          <path
            key={x}
            transform={"translate(" + x + " " + y + ") scale(" + s / 10 + ")"}
            d="M0-13Q1-1 10 0Q1 1 0 13Q-1 1-10 0Q-1-1 0-13"
          />
        ))}
      </g>
    </svg>
  );
}
