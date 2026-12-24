// A self-contained, scalable shop illustration for the sign-in page.
export default function Store() {
  return (
    <svg viewBox="0 0 600 450" className="store" aria-hidden="true">
      <defs>
        <linearGradient id="wall" x2="0" y2="1">
          <stop stopColor="#bbcaff" />
          <stop offset=".32" stopColor="#edf3ff" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <linearGradient id="awning" x2=".2" y2="1">
          <stop stopColor="#1654ed" />
          <stop offset=".6" stopColor="#538aff" />
          <stop offset="1" stopColor="#2760ff" />
        </linearGradient>
        <linearGradient id="glass" x2=".2" y2="1">
          <stop stopColor="#456ace" />
          <stop offset="1" stopColor="#a3caff" />
        </linearGradient>
        <linearGradient id="roof" x2=".9" y2=".3">
          <stop stopColor="#679cff" />
          <stop offset="1" stopColor="#1747de" />
        </linearGradient>
        <linearGradient id="pot" x2="1" y2=".15">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#acbef9" />
        </linearGradient>
        <linearGradient id="leaf" x2=".8" y2="1">
          <stop stopColor="#54e2c0" />
          <stop offset="1" stopColor="#009595" />
        </linearGradient>
        <linearGradient id="area" x2="0" y2="1">
          <stop stopColor="#78a9ff" />
          <stop offset="1" stopColor="#eff6ff" />
        </linearGradient>
        <filter id="lift" x="-50%" y="-50%" width="200%" height="220%">
          <feDropShadow
            dx="0"
            dy="12"
            stdDeviation="13"
            floodColor="#284cbd"
            floodOpacity=".22"
          />
        </filter>
        <filter id="blur" x="-50%" y="-100%" width="200%" height="300%">
          <feGaussianBlur stdDeviation="12" />
        </filter>
        <g id="parcel">
          <path fill="#ffca80" d="M0 9 29 0 59 9 30 19Z" />
          <path fill="#f49b42" d="M0 9 30 19V52L0 41Z" />
          <path fill="#ffb450" d="M30 19 59 9V42L30 52Z" />
          <path fill="#fff0c6" d="M12 5 19 3 48 13V23L41 25V15Z" />
          <path stroke="#b97639" strokeWidth="2" d="m5 35 8 3m-8-7 6 2" />
        </g>
        <g id="spark">
          <path
            d="M0-11Q1 0 10 0Q1 1 0 11Q-1 1-10 0Q-1-1 0-11"
            fill="#648efa"
          />
        </g>
      </defs>
      <circle cx="295" cy="229" r="202" fill="#fff" opacity=".36" />
      <circle cx="295" cy="229" r="170" fill="#fff" opacity=".4" />
      <path
        d="M92 279Q18 201 114 142T314 96Q584 103 516 304"
        stroke="#8faafa"
        strokeWidth="2"
        strokeDasharray="5 7"
        fill="none"
      />
      <use href="#spark" x="166" y="75" />
      <use href="#spark" x="537" y="230" />
      <use href="#spark" x="65" y="322" />
      <circle fill="#7fa4ff" cx="508" cy="299" r="5" />
      <circle fill="#ffaf4c" cx="335" cy="56" r="5" />
      <ellipse
        cx="302"
        cy="389"
        rx="200"
        ry="27"
        fill="#5e86e3"
        opacity=".34"
        filter="url(#blur)"
      />
      <path
        fill="#a8bdfa"
        d="M105 339 347 313 492 351V364Q492 371 483 374L291 420Q281 423 272 420L110 369Q103 366 103 360Z"
      />
      <path
        fill="#f9fcff"
        d="M109 345 303 302 488 347Q502 352 486 359L291 406Q281 409 272 406L110 358Q95 351 109 345"
      />
      <path fill="#cbd8ff" d="M153 345 366 319 458 349 287 390Z" />
      {/* Side wall, storefront and cornice */}
      <path fill="#b1c7ff" d="M156 148 254 120 254 314 156 338Z" />
      <path fill="url(#wall)" d="M252 157 444 128V343L252 379Z" />
      <path fill="#cfddff" d="M154 142 252 169V379L154 342Z" />
      <path fill="#9fbaff" d="M154 166 252 192V282L154 238Z" />
      <path fill="#3869ed" d="M150 329 253 365V380L150 344Z" />
      <path fill="#2451c4" d="M253 365 447 331V346L253 380Z" />
      <path fill="#fff" d="M143 124 336 99 454 119 249 152Z" />
      <path fill="url(#roof)" d="M142 124 249 150 249 188 142 160Z" />
      <path fill="#264ec7" d="M249 150 454 119V155L249 188Z" />
      <path fill="#8cb6ff" d="M158 125 335 104 436 120 249 145Z" />
      <g transform="matrix(1 -.16 0 1 252 183)">
        <rect x="78" y="-30" width="8" height="12" rx="2" fill="#fff" />
        <rect x="91" y="-35" width="8" height="17" rx="2" fill="#fff" />
        <rect x="104" y="-41" width="8" height="23" rx="2" fill="#fff" />
        <rect x="16" y="57" width="104" height="108" rx="4" fill="#2c53b4" />
        <rect x="21" y="62" width="94" height="98" fill="url(#glass)" />
        <path
          fill="#eef9ff"
          opacity=".42"
          d="M22 132 78 62H100L22 151ZM41 159 115 66V74L49 159Z"
        />
        <path fill="#3868cf" d="M21 133H115V139H21Z" />
        {[0, 1, 2, 3, 4].map((n) => (
          <g
            key={n}
            transform={
              "translate(" + (27 + n * 17) + " " + (n % 2 ? 110 : 114) + ")"
            }
          >
            <rect
              width="13"
              height={n % 2 ? 23 : 19}
              rx="2"
              fill={["#ffbd57", "#fff", "#83e2cb", "#ffd18e", "#fff"][n]}
            />
            <rect x="2" y="5" width="9" height="4" rx="1" fill="#4580ec" />
          </g>
        ))}
        <path stroke="#f7fbff" strokeWidth="5" d="M68 60V163" />
        <rect x="130" y="57" width="50" height="125" rx="3" fill="#2548a8" />
        <rect x="135" y="62" width="40" height="114" fill="url(#glass)" />
        <path fill="white" opacity=".3" d="M135 128 175 76V94L135 144Z" />
        <rect x="139" y="118" width="4" height="19" rx="2" fill="#fff" />
        <path fill="white" d="M128 182H182L194 190H137Z" />
        <path fill="#a9bff6" d="M137 190H194V197H137Z" />
        <path fill="#e9f0ff" d="M128 182 137 190V197L128 189Z" />
      </g>
      <g transform="matrix(1 .32 0 1 154 168)">
        <rect x="17" y="60" width="65" height="88" rx="4" fill="#547fe3" />
        <rect x="22" y="65" width="55" height="77" fill="url(#glass)" />
        <path d="M22 121 66 65H77V74L23 142Z" fill="white" opacity=".24" />
        <path stroke="#cfdeff" strokeWidth="5" d="M50 65V145M22 115H77" />
      </g>
      {/* Fabric awning */}
      <path fill="#234dcb" d="M249 176 142 150 119 196 249 231 269 232Z" />
      {Array.from({ length: 5 }, (_, i) => (
        <g
          key={i}
          transform={
            "matrix(1 .26 0 1 " +
            (142 + i * 21.4) +
            " " +
            (150 + i * 5.56) +
            ")"
          }
        >
          <path
            d="M0 0H22L-1 52H-23Z"
            fill={i % 2 ? "#e5eeff" : "url(#awning)"}
          />
          <path
            d="M-23 52H-1V57A11 11 0 0 1-23 57Z"
            fill={i % 2 ? "#becff5" : "#2255de"}
          />
        </g>
      ))}
      <path fill="#1c46c5" d="M249 178 226 230Q247 260 271 226Z" />
      <path fill="url(#awning)" d="M249 178 226 230 270 230Z" />
      {Array.from({ length: 9 }, (_, i) => (
        <g
          key={i}
          transform={
            "matrix(1 -.15 0 1 " +
            (249 + i * 22.8) +
            " " +
            (178 - i * 3.42) +
            ")"
          }
        >
          <path
            d="M0 0H23.1L44 55H21Z"
            fill={i % 2 ? "#fbfdff" : "url(#awning)"}
          />
          <path
            d="M21 55H44V61A11.5 11.5 0 0 1 21 61Z"
            fill={i % 2 ? "#dce8ff" : "#204bce"}
          />
        </g>
      ))}
      <ellipse cx="150" cy="354" rx="40" ry="7" fill="#87a4ed" opacity=".38" />
      <path
        fill="url(#leaf)"
        d="M147 329C70 291 99 244 121 279Q143 319 143 306C103 212 176 205 151 305C176 237 207 283 153 329Z"
      />
      <path
        d="M145 326 140 264M148 322 168 287M141 323 114 289"
        stroke="#00827b"
        strokeWidth="2"
        fill="none"
      />
      <path fill="url(#pot)" d="M120 314H172L166 350Q146 361 126 350Z" />
      <ellipse cx="146" cy="314" rx="26" ry="6" fill="#f6fbff" />
      <use href="#parcel" x="218" y="331" />
      <use href="#parcel" x="263" y="342" />
      <use href="#parcel" x="239" y="293" />
      <g filter="url(#lift)" transform="translate(52 120) rotate(-8 60 58)">
        <rect width="125" height="112" rx="18" fill="#fff" />
        <g fill="#a6bdfc">
          <rect x="19" y="18" width="43" height="5" rx="2.5" />
          <rect x="19" y="29" width="25" height="4" rx="2" />
        </g>
        {[22, 38, 30, 53, 67].map((h, i) => (
          <rect
            key={i}
            x={19 + i * 18}
            y={94 - h}
            width="13"
            height={h}
            rx="4"
            fill={["#aecaff", "#78a6ff", "#8cb5ff", "#548cff", "#2e60ff"][i]}
          />
        ))}
      </g>
      <g filter="url(#lift)" transform="translate(378 48) rotate(7 75 55)">
        <rect width="155" height="105" rx="18" fill="white" />
        <path
          d="M17 70 45 52 65 60 93 33 109 42 137 16V87H17Z"
          fill="url(#area)"
        />
        <path
          d="M17 70 45 52 65 60 93 33 109 42 137 16M120 16H137V33"
          stroke="#2463f8"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <circle
          cx="45"
          cy="52"
          r="5"
          fill="white"
          stroke="#2463f8"
          strokeWidth="3"
        />
      </g>
    </svg>
  );
}
