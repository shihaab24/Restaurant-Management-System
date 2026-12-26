import type { CSSProperties } from 'react';

const PlateName = ({ text }: { text: string }) => (
  <text
    y={text.length > 4 ? 22 : 24}
    textAnchor="middle"
    className="plate-name"
    fontSize={text.length > 4 ? 19 : 25}
  >
    {text}
  </text>
);

/** Drawn for Ahvanam. The parts that move are named by class and move in menu.css. */
export const ChefArt = ({ veg, nonVeg }: { veg: string; nonVeg: string }) => (
  <svg className="chefsvg" viewBox="0 0 390 452" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
    <g className="rays" style={{ transformOrigin: '195px 184px' }}>
      <path transform="rotate(0 195 184)" d="M195 184L152-330H238Z" fill="#f4c65f" opacity=".085" />
      <path
        transform="rotate(25.714285714285715 195 184)"
        d="M195 184L152-330H238Z"
        fill="#f4c65f"
        opacity=".085"
      />
      <path
        transform="rotate(51.42857142857143 195 184)"
        d="M195 184L152-330H238Z"
        fill="#f4c65f"
        opacity=".085"
      />
      <path
        transform="rotate(77.14285714285714 195 184)"
        d="M195 184L152-330H238Z"
        fill="#f4c65f"
        opacity=".085"
      />
      <path
        transform="rotate(102.85714285714286 195 184)"
        d="M195 184L152-330H238Z"
        fill="#f4c65f"
        opacity=".085"
      />
      <path
        transform="rotate(128.57142857142858 195 184)"
        d="M195 184L152-330H238Z"
        fill="#f4c65f"
        opacity=".085"
      />
      <path
        transform="rotate(154.28571428571428 195 184)"
        d="M195 184L152-330H238Z"
        fill="#f4c65f"
        opacity=".085"
      />
      <path transform="rotate(180 195 184)" d="M195 184L152-330H238Z" fill="#f4c65f" opacity=".085" />
      <path
        transform="rotate(205.71428571428572 195 184)"
        d="M195 184L152-330H238Z"
        fill="#f4c65f"
        opacity=".085"
      />
      <path
        transform="rotate(231.42857142857142 195 184)"
        d="M195 184L152-330H238Z"
        fill="#f4c65f"
        opacity=".085"
      />
      <path
        transform="rotate(257.14285714285717 195 184)"
        d="M195 184L152-330H238Z"
        fill="#f4c65f"
        opacity=".085"
      />
      <path
        transform="rotate(282.85714285714283 195 184)"
        d="M195 184L152-330H238Z"
        fill="#f4c65f"
        opacity=".085"
      />
      <path
        transform="rotate(308.57142857142856 195 184)"
        d="M195 184L152-330H238Z"
        fill="#f4c65f"
        opacity=".085"
      />
      <path
        transform="rotate(334.2857142857143 195 184)"
        d="M195 184L152-330H238Z"
        fill="#f4c65f"
        opacity=".085"
      />
    </g>
    <circle cx="195" cy="184" r="152" fill="url(#chef-sun)" />
    <circle cx="195" cy="184" r="152" fill="none" stroke="#0a2026" strokeWidth="4" />
    <g className="ring" style={{ transformOrigin: '195px 184px' }}>
      <circle
        cx="195"
        cy="184"
        r="164"
        fill="none"
        stroke="#fff4d2"
        strokeWidth="3.400"
        strokeDasharray="210 34 60 40"
        strokeLinecap="round"
      />
    </g>
    <g className="breath">
      <path
        d="M195 212C158 210 134 221 119 244 102 271 98 322 103 374 106 424 112 500 116 640H274C278 500 284 424 287 374 292 322 288 271 271 244 256 221 232 210 195 212Z"
        fill="#fbf7ea"
        stroke="#0a2026"
        strokeWidth="5"
      />
      <path
        d="M121 250C106 276 103 324 107 374 109 416 114 500 118 640H156C142 440 138 330 158 262 146 262 132 258 121 250Z"
        fill="#c3dcdb"
      />
      <path
        d="M205 238C216 270 219 320 217 392"
        stroke="#0a2026"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
      <circle cx="203" cy="300" r="4.600" fill="#f4c65f" stroke="#0a2026" strokeWidth="2.400" />
      <circle cx="184" cy="300" r="4.600" fill="#f4c65f" stroke="#0a2026" strokeWidth="2.400" />
      <circle cx="203" cy="328" r="4.600" fill="#f4c65f" stroke="#0a2026" strokeWidth="2.400" />
      <circle cx="184" cy="328" r="4.600" fill="#f4c65f" stroke="#0a2026" strokeWidth="2.400" />
      <circle cx="203" cy="356" r="4.600" fill="#f4c65f" stroke="#0a2026" strokeWidth="2.400" />
      <circle cx="184" cy="356" r="4.600" fill="#f4c65f" stroke="#0a2026" strokeWidth="2.400" />
      <path
        d="M122 392C160 382 230 382 268 392L272 640H118Z"
        fill="#12606d"
        stroke="#0a2026"
        strokeWidth="4.600"
      />
      <path d="M126 402C164 392 226 392 264 402" stroke="#f4c65f" strokeWidth="3" fill="none" />
      <path d="M228 396C238 430 240 500 238 636H269L264 402Z" fill="#0b434e" />
    </g>
    <g className="head" style={{ transformOrigin: '195px 210px' }}>
      <path d="M174 186H216V216C206 228 184 228 174 216Z" fill="#b9754a" stroke="#0a2026" strokeWidth="4" />
      <ellipse cx="145" cy="158" rx="10" ry="13" fill="#dd9c6c" stroke="#0a2026" strokeWidth="4.200" />
      <ellipse cx="245" cy="158" rx="10" ry="13" fill="#c98556" stroke="#0a2026" strokeWidth="4.200" />
      <path
        d="M150 118C143 168 156 207 195 208 234 207 247 168 240 118Z"
        fill="#e3a676"
        stroke="#0a2026"
        strokeWidth="4.800"
        strokeLinejoin="round"
      />
      <path d="M237 122C242 168 228 203 192 205 214 194 224 168 222 122Z" fill="#c98556" />
      <path
        d="M150 116C147 134 149 146 152 154 159 147 162 134 162 118ZM240 116C243 134 241 146 238 154 231 147 228 134 228 118Z"
        fill="#0a2026"
      />
      <ellipse cx="164" cy="172" rx="9" ry="5.500" fill="#e8674f" opacity=".42" />
      <ellipse cx="226" cy="172" rx="9" ry="5.500" fill="#e8674f" opacity=".42" />
      <path
        d="M165 139C170 131 180 130 187 135M203 135C210 130 220 131 225 139"
        stroke="#0a2026"
        strokeWidth="5.400"
        strokeLinecap="round"
        fill="none"
      />
      <g className="eyes" style={{ transformOrigin: '195px 153px' }}>
        <ellipse cx="177" cy="153" rx="5" ry="7" fill="#0a2026" />
        <ellipse cx="213" cy="153" rx="5" ry="7" fill="#0a2026" />
        <circle cx="179" cy="150" r="1.900" fill="#fff" />
        <circle cx="215" cy="150" r="1.900" fill="#fff" />
      </g>
      <path
        d="M179 184C184 201 206 201 211 184Z"
        fill="#7a1f20"
        stroke="#0a2026"
        strokeWidth="3.400"
        strokeLinejoin="round"
      />
      <path d="M186 194C191 190 199 190 204 194 199 199 191 199 186 194Z" fill="#f0806c" />
      <g className="tash" style={{ transformOrigin: '195px 176px' }}>
        <path
          d="M195 173C186 166 175 171 169 178 164 183 156 181 155 171 149 184 160 196 173 192 183 190 190 184 195 180 200 184 207 190 217 192 230 196 241 184 235 171 234 181 226 183 221 178 215 171 204 166 195 173Z"
          fill="#0a2026"
        />
        <path
          d="M178 178C182 174 187 173 191 175M212 178C208 174 203 173 199 175"
          stroke="#3f5a60"
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
        />
      </g>
      <path
        d="M188 154C181 164 182 173 195 173S209 164 202 154"
        fill="#e3a676"
        stroke="#0a2026"
        strokeWidth="3.600"
        strokeLinecap="round"
      />
      <path
        d="M152 100C124 101 113 66 139 52 136 24 170 6 194 24 214 3 254 15 253 46 279 57 271 98 238 100Z"
        fill="#fdfaf0"
        stroke="#0a2026"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path
        d="M250 47C274 58 268 93 238 97L206 95C232 88 240 70 232 50 238 53 245 51 250 47Z"
        fill="#c3dcdb"
      />
      <path d="M128 84C134 92 142 96 152 97L172 95C158 92 142 88 128 84Z" fill="#c3dcdb" />
      <path
        d="M139 52C143 60 151 64 160 63M253 46C248 55 240 58 231 55M181 92C178 76 180 62 187 52M209 92C213 80 213 70 209 60"
        stroke="#0a2026"
        strokeWidth="3.400"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M148 96C178 87 212 87 242 96L243 128C212 117 178 117 147 128Z"
        fill="#fdfaf0"
        stroke="#0a2026"
        strokeWidth="4.800"
        strokeLinejoin="round"
      />
      <path d="M222 94C230 95 235 96 240 98L241 124C234 122 228 121 221 120Z" fill="#c3dcdb" />
      <path d="M149 119C180 109 210 109 241 119" stroke="#12606d" strokeWidth="6" fill="none" />
    </g>
    <g className="scarf">
      <path
        d="M156 212C170 202 184 206 195 216 206 206 220 202 234 212 234 230 216 238 195 239 174 238 156 230 156 212Z"
        fill="#d2402f"
        stroke="#0a2026"
        strokeWidth="4.400"
        strokeLinejoin="round"
      />
      <path d="M231 214C230 228 214 235 197 236 212 228 222 220 224 210Z" fill="#9f2820" />
      <path
        d="M190 230C178 236 172 248 173 260 182 258 190 252 195 243 200 252 208 258 217 260 218 248 212 236 200 230Z"
        fill="#d2402f"
        stroke="#0a2026"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <rect x="184" y="222" width="22" height="18" rx="8" fill="#e2563f" stroke="#0a2026" strokeWidth="4" />
    </g>
    <g fill="none" stroke="#fff1c4" strokeWidth="4.400" strokeLinecap="round">
      <g className="steam" style={{ '--d': '0s' } as CSSProperties} transform="translate(97 0)">
        <path d="M-9 168C-20 156 6 148-4 134S-16 118-4 106" />
        <path d="M9 164C0 154 20 146 11 132S4 118 14 108" />
      </g>
      <g className="steam" style={{ '--d': '1.3s' } as CSSProperties} transform="translate(293 0)">
        <path d="M-9 168C-20 156 6 148-4 134S-16 118-4 106" />
        <path d="M9 164C0 154 20 146 11 132S4 118 14 108" />
      </g>
    </g>
    <g className="carry l">
      <g transform="">
        <path
          d="M130 292C156 326 156 402 124 435 104 454 68 448 60 421 54 398 75 382 79 358L117 354C118 336 122 316 130 292Z"
          fill="#fbf7ea"
          stroke="#0a2026"
          strokeWidth="4.600"
          strokeLinejoin="round"
        />
        <path
          d="M127 306C150 338 148 396 122 427 108 442 88 444 76 436 104 432 122 408 122 372 122 348 124 326 127 306Z"
          fill="#c3dcdb"
        />
        <path
          d="M116 372C114 384 108 392 100 397M70 408C76 404 80 399 82 393"
          stroke="#0a2026"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M84 352C80 342 62 337 55 326 51 317 61 312 70 316L128 314C138 311 146 319 139 327 131 337 118 341 115 350Z"
          fill="#dd9c6c"
          stroke="#0a2026"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path
          d="M114 346C118 338 130 334 136 326 122 330 104 332 88 331 98 336 104 342 104 348Z"
          fill="#b9754a"
        />
        <path
          d="M73 361L71 346 122 340 125 355Z"
          fill="#12606d"
          stroke="#0a2026"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path d="M75 351L121 345.500" stroke="#f4c65f" strokeWidth="2.800" />
      </g>
      <g transform="translate(97 274)">
        <g className="plt">
          <ellipse cy="10" rx="91" ry="45" fill="#0a2026" />
          <ellipse cy="7" rx="88.500" ry="42.500" fill="#b67c25" />
          <ellipse rx="90" ry="44" fill="#f4c65f" stroke="#0a2026" strokeWidth="4.200" />
          <path
            d="M-84-8C-76-32-40-40 0-40"
            stroke="#ffeab2"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
          />
          <ellipse cy="1" rx="77" ry="34" fill="#fffaf0" stroke="#0a2026" strokeWidth="2.600" />
          <path d="M-60-14C-40 0 40 0 60-14L62-8C40 5-40 5-62-8Z" fill="#dcd2b8" />
          <path
            d="M-54-13C-50-38-28-52 0-52C28-52 50-38 54-13C36 0-36 0-54-13Z"
            fill="#f7c94f"
            stroke="#0a2026"
            strokeWidth="3.600"
            strokeLinejoin="round"
          />
          <path d="M-50-14C-34-3 34-3 50-14C46-24 42-30 36-36C38-22 12-14-50-14Z" fill="#e29f2c" />
          <g stroke="#fff6d8" strokeWidth="2.600" strokeLinecap="round">
            <path d="M-34-22l7-3M-20-12l7 2M-8-28l6-3M12-10l7-2M26-22l6 3M-28-34l5-4M34-13l6-3M4-18l6 2" />
          </g>
          <g transform="translate(-14 -46) rotate(-34) scale(0.8)">
            <path
              d="M0 0C8-10 8-24 0-33C-8-24-8-10 0 0Z"
              fill="#3aa267"
              stroke="#0a2026"
              strokeWidth="2.600"
              strokeLinejoin="round"
            />
            <path d="M0-3V-25" stroke="#0a2026" strokeWidth="1.800" strokeLinecap="round" />
          </g>
          <g transform="translate(16 -46) rotate(32) scale(0.8)">
            <path
              d="M0 0C8-10 8-24 0-33C-8-24-8-10 0 0Z"
              fill="#59bb7c"
              stroke="#0a2026"
              strokeWidth="2.600"
              strokeLinejoin="round"
            />
            <path d="M0-3V-25" stroke="#0a2026" strokeWidth="1.800" strokeLinecap="round" />
          </g>
          <g
            transform="translate(-20 -42) rotate(-10)"
            stroke="#0a2026"
            strokeWidth="2.600"
            strokeLinejoin="round"
          >
            <path d="M-12-6L0-12 12-6 0 0Z" fill="#fff8e4" />
            <path d="M-12-6V7L0 13V0Z" fill="#f4d391" />
            <path d="M12-6V7L0 13V0Z" fill="#dda450" />
          </g>
          <g
            transform="translate(20 -42) rotate(10)"
            stroke="#0a2026"
            strokeWidth="2.600"
            strokeLinejoin="round"
          >
            <path d="M-12-6L0-12 12-6 0 0Z" fill="#fff8e4" />
            <path d="M-12-6V7L0 13V0Z" fill="#f4d391" />
            <path d="M12-6V7L0 13V0Z" fill="#dda450" />
          </g>
          <g
            transform="translate(0 -51) rotate(0)"
            stroke="#0a2026"
            strokeWidth="2.600"
            strokeLinejoin="round"
          >
            <path d="M-12-6L0-12 12-6 0 0Z" fill="#fff8e4" />
            <path d="M-12-6V7L0 13V0Z" fill="#f4d391" />
            <path d="M12-6V7L0 13V0Z" fill="#dda450" />
          </g>
          <g className="lid veg">
            <path
              d="M-6-84C-15-86-13-98 0-98S15-86 6-84Z"
              fill="#f4c65f"
              stroke="#0a2026"
              strokeWidth="3.600"
              strokeLinejoin="round"
            />
            <path
              d="M-60-15C-60-62-34-84 0-84S60-62 60-15C40-1-40-1-60-15Z"
              fill="#fbf7ea"
              stroke="#0a2026"
              strokeWidth="4.200"
              strokeLinejoin="round"
            />
            <path d="M57-16C57-46 46-68 26-77C42-54 40-26 12-7C34-8 48-11 57-16Z" fill="#b9d6d6" />
            <path
              d="M-46-26C-45-46-36-61-23-69"
              stroke="#fff"
              strokeWidth="7"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M-60-15C-40-1 40-1 60-15"
              stroke="#f4c65f"
              strokeWidth="6"
              fill="none"
              transform="translate(0 -5.500)"
            />
            <path d="M-59-23C-38-10 38-10 59-23" stroke="#0a2026" strokeWidth="2.400" fill="none" />
            <g transform="translate(0 -46)">
              <circle r="17" fill="#fffaf0" stroke="#0a2026" strokeWidth="3" />
              <path d="M-8 8C-11-5-2-11 10-10C11 2 5 11-8 8Z" fill="#2f9a5e" />
              <path
                d="M-9 10C-5 3 0-1 5-5"
                stroke="#fffaf0"
                strokeWidth="2"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          </g>
          <PlateName text={veg} />
        </g>
      </g>
    </g>
    <g className="carry r">
      <g transform="translate(390 0) scale(-1 1)">
        <path
          d="M130 292C156 326 156 402 124 435 104 454 68 448 60 421 54 398 75 382 79 358L117 354C118 336 122 316 130 292Z"
          fill="#fbf7ea"
          stroke="#0a2026"
          strokeWidth="4.600"
          strokeLinejoin="round"
        />
        <path
          d="M127 306C150 338 148 396 122 427 108 442 88 444 76 436 104 432 122 408 122 372 122 348 124 326 127 306Z"
          fill="#c3dcdb"
        />
        <path
          d="M116 372C114 384 108 392 100 397M70 408C76 404 80 399 82 393"
          stroke="#0a2026"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M84 352C80 342 62 337 55 326 51 317 61 312 70 316L128 314C138 311 146 319 139 327 131 337 118 341 115 350Z"
          fill="#dd9c6c"
          stroke="#0a2026"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path
          d="M114 346C118 338 130 334 136 326 122 330 104 332 88 331 98 336 104 342 104 348Z"
          fill="#b9754a"
        />
        <path
          d="M73 361L71 346 122 340 125 355Z"
          fill="#12606d"
          stroke="#0a2026"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path d="M75 351L121 345.500" stroke="#f4c65f" strokeWidth="2.800" />
      </g>
      <g transform="translate(293 274)">
        <g className="plt">
          <ellipse cy="10" rx="91" ry="45" fill="#0a2026" />
          <ellipse cy="7" rx="88.500" ry="42.500" fill="#b67c25" />
          <ellipse rx="90" ry="44" fill="#f4c65f" stroke="#0a2026" strokeWidth="4.200" />
          <path
            d="M-84-8C-76-32-40-40 0-40"
            stroke="#ffeab2"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
          />
          <ellipse cy="1" rx="77" ry="34" fill="#fffaf0" stroke="#0a2026" strokeWidth="2.600" />
          <path d="M-60-14C-40 0 40 0 60-14L62-8C40 5-40 5-62-8Z" fill="#dcd2b8" />
          <path
            d="M-54-13C-50-38-28-52 0-52C28-52 50-38 54-13C36 0-36 0-54-13Z"
            fill="#f2b544"
            stroke="#0a2026"
            strokeWidth="3.600"
            strokeLinejoin="round"
          />
          <path d="M-50-14C-34-3 34-3 50-14C46-24 42-30 36-36C38-22 12-14-50-14Z" fill="#cf7f25" />
          <g stroke="#fff6d8" strokeWidth="2.600" strokeLinecap="round">
            <path d="M-34-22l7-3M-20-12l7 2M-8-28l6-3M12-10l7-2M26-22l6 3M-28-34l5-4M34-13l6-3M4-18l6 2" />
          </g>
          <g transform="translate(-34 -34) rotate(-50) scale(0.7)">
            <path
              d="M0 0C8-10 8-24 0-33C-8-24-8-10 0 0Z"
              fill="#3aa267"
              stroke="#0a2026"
              strokeWidth="2.600"
              strokeLinejoin="round"
            />
            <path d="M0-3V-25" stroke="#0a2026" strokeWidth="1.800" strokeLinecap="round" />
          </g>
          <g transform="translate(34 -34) rotate(50) scale(0.7)">
            <path
              d="M0 0C8-10 8-24 0-33C-8-24-8-10 0 0Z"
              fill="#59bb7c"
              stroke="#0a2026"
              strokeWidth="2.600"
              strokeLinejoin="round"
            />
            <path d="M0-3V-25" stroke="#0a2026" strokeWidth="1.800" strokeLinecap="round" />
          </g>
          <g
            transform="translate(-9 -50) rotate(118)"
            stroke="#0a2026"
            strokeWidth="3"
            strokeLinejoin="round"
          >
            <path
              d="M-4 14L-3.500 28C-10 27-12 35-5 37-3 41 3 41 5 37 12 35 10 27 3.500 28L4 14Z"
              fill="#fff3dc"
            />
            <path d="M0-24C14-24 19-10 16 1 13 12 7 18 0 18S-13 12-16 1C-19-10-14-24 0-24Z" fill="#d9742c" />
            <path d="M13 3C10 12 6 15.500 0 15.500S-9 13-12 6C-3 9 7 8 13 3Z" fill="#a94a19" stroke="none" />
            <path
              d="M-8-11C-9-7-9-3-8 0"
              stroke="#ffc786"
              strokeWidth="3.400"
              strokeLinecap="round"
              fill="none"
            />
          </g>
          <g
            transform="translate(9 -46) rotate(-118)"
            stroke="#0a2026"
            strokeWidth="3"
            strokeLinejoin="round"
          >
            <path
              d="M-4 14L-3.500 28C-10 27-12 35-5 37-3 41 3 41 5 37 12 35 10 27 3.500 28L4 14Z"
              fill="#fff3dc"
            />
            <path d="M0-24C14-24 19-10 16 1 13 12 7 18 0 18S-13 12-16 1C-19-10-14-24 0-24Z" fill="#d9742c" />
            <path d="M13 3C10 12 6 15.500 0 15.500S-9 13-12 6C-3 9 7 8 13 3Z" fill="#a94a19" stroke="none" />
            <path
              d="M-8-11C-9-7-9-3-8 0"
              stroke="#ffc786"
              strokeWidth="3.400"
              strokeLinecap="round"
              fill="none"
            />
          </g>
          <g className="lid non">
            <path
              d="M-6-84C-15-86-13-98 0-98S15-86 6-84Z"
              fill="#f4c65f"
              stroke="#0a2026"
              strokeWidth="3.600"
              strokeLinejoin="round"
            />
            <path
              d="M-60-15C-60-62-34-84 0-84S60-62 60-15C40-1-40-1-60-15Z"
              fill="#fbf7ea"
              stroke="#0a2026"
              strokeWidth="4.200"
              strokeLinejoin="round"
            />
            <path d="M57-16C57-46 46-68 26-77C42-54 40-26 12-7C34-8 48-11 57-16Z" fill="#b9d6d6" />
            <path
              d="M-46-26C-45-46-36-61-23-69"
              stroke="#fff"
              strokeWidth="7"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M-60-15C-40-1 40-1 60-15"
              stroke="#f4c65f"
              strokeWidth="6"
              fill="none"
              transform="translate(0 -5.500)"
            />
            <path d="M-59-23C-38-10 38-10 59-23" stroke="#0a2026" strokeWidth="2.400" fill="none" />
            <g transform="translate(0 -46)">
              <circle r="17" fill="#fffaf0" stroke="#0a2026" strokeWidth="3" />
              <path d="M-1.500 3.500L-7 9" stroke="#c23a3a" strokeWidth="3.400" strokeLinecap="round" />
              <circle cx="-8.800" cy="8" r="2.500" fill="#c23a3a" />
              <circle cx="-6.500" cy="10.600" r="2.500" fill="#c23a3a" />
              <path
                d="M-3 4.500C-6-1-3-10 4-10.500 10-10.500 11.500-4 9 0 6 4.500 1 6.500-3 4.500Z"
                fill="#c23a3a"
              />
            </g>
          </g>
          <PlateName text={nonVeg} />
        </g>
      </g>
    </g>
    <defs>
      <radialGradient id="chef-sun" cx=".45" cy=".35" r=".8">
        <stop stopColor="#ffd978" />
        <stop offset=".7" stopColor="#f3b440" />
        <stop offset="1" stopColor="#df952a" />
      </radialGradient>
    </defs>
  </svg>
);

/** Herbs, chillies and spices that float slowly behind the chef. */
const FLOATS = [
  <g key="0">
    <g transform="translate(0 20) rotate(0) scale(1)">
      <path
        d="M0 0C8-10 8-24 0-33C-8-24-8-10 0 0Z"
        fill="#3aa267"
        stroke="#0a2026"
        strokeWidth="2.600"
        strokeLinejoin="round"
      />
      <path d="M0-3V-25" stroke="#0a2026" strokeWidth="1.800" strokeLinecap="round" />
    </g>
  </g>,
  <g key="1">
    <path
      d="M-16 6C-6 12 12 8 18-8C8-2-6-4-16 6Z"
      fill="#d2402f"
      stroke="#0a2026"
      strokeWidth="2.600"
      strokeLinejoin="round"
    />
    <path
      d="M17-8C18-13 22-14 24-15"
      stroke="#3aa267"
      strokeWidth="3.600"
      strokeLinecap="round"
      fill="none"
    />
  </g>,
  <g key="2">
    <g fill="#b8752c" stroke="#0a2026" strokeWidth="2.200" strokeLinejoin="round">
      <path transform="rotate(0)" d="M0-3C5-7 4-14 0-18C-4-14-5-7 0-3Z" />
      <path transform="rotate(45)" d="M0-3C5-7 4-14 0-18C-4-14-5-7 0-3Z" />
      <path transform="rotate(90)" d="M0-3C5-7 4-14 0-18C-4-14-5-7 0-3Z" />
      <path transform="rotate(135)" d="M0-3C5-7 4-14 0-18C-4-14-5-7 0-3Z" />
      <path transform="rotate(180)" d="M0-3C5-7 4-14 0-18C-4-14-5-7 0-3Z" />
      <path transform="rotate(225)" d="M0-3C5-7 4-14 0-18C-4-14-5-7 0-3Z" />
      <path transform="rotate(270)" d="M0-3C5-7 4-14 0-18C-4-14-5-7 0-3Z" />
      <path transform="rotate(315)" d="M0-3C5-7 4-14 0-18C-4-14-5-7 0-3Z" />
      <circle r="3.600" fill="#f4c65f" />
    </g>
  </g>,
  <g key="3">
    <g transform="translate(0 20) rotate(20) scale(0.8)">
      <path
        d="M0 0C8-10 8-24 0-33C-8-24-8-10 0 0Z"
        fill="#59bb7c"
        stroke="#0a2026"
        strokeWidth="2.600"
        strokeLinejoin="round"
      />
      <path d="M0-3V-25" stroke="#0a2026" strokeWidth="1.800" strokeLinecap="round" />
    </g>
  </g>,
  <g key="4">
    <path d="M-14 3C-10-7 8-9 14-2C10 8-8 10-14 3Z" fill="#9cc06a" stroke="#0a2026" strokeWidth="2.400" />
    <path d="M-10 2C-3-1 5-2 11-1.500" stroke="#0a2026" strokeWidth="1.600" fill="none" />
  </g>,
];
export const Garnish = () => (
  <div className="garnish" aria-hidden="true">
    {Array.from({ length: 10 }, (_, i) => (
      <svg
        key={i}
        className="fl"
        viewBox="-30 -30 60 60"
        style={
          {
            left: `${(i * 37 + 5) % 94}%`,
            '--s': 0.55 + ((i * 7) % 5) * 0.13,
            '--t': `${15 + ((i * 5) % 9)}s`,
            '--dl': `-${(i * 4.3).toFixed(1)}s`,
            '--r': `${i % 2 ? 260 : -220}deg`,
            '--x': `${((i % 3) - 1) * 26}px`,
          } as CSSProperties
        }
      >
        {FLOATS[i % FLOATS.length]}
      </svg>
    ))}
  </div>
);
