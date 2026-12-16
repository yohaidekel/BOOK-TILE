// =============================================================
//  book-tile.ts  —  micro:bit A, on the wall tile (wireless)
//  Wall button on P1, servo (TowerPro SG-5010) on P2 (same IO extender).
//  Paste into a NEW, EMPTY MakeCode project, JavaScript mode.
// =============================================================

// ---- settings you may change --------------------------------
const GROUP = 77              // radio group (same on both micro:bits)
let PRESSED: number = 1       // Gravity digital button reads 1 when pressed.
                              // A plain button between P1 and GND reads 0: set PRESSED = 0
let REVERSED: boolean = false// true = the servo turns the other way (swap if the cover moves backwards)
const CLOSED_ANGLE = 0        // cover closed  (0-180, counted from the closed side)
const OPEN_ANGLE = 100        // cover open    (bigger = opens wider)
const PLACE_DELAY_MS = 1000   // after "phone in place": time to pull the hand out
const NEXT_DELAY_MS = 1000    // after "next scene": time to pull the hand out
const LEAVE_DELAY_MS = 4000   // after "take my phone": time to take the phone out
const OPEN_TIMEOUT_MS = 90000 // cover open but nobody placed a phone -> close
const DEBOUNCE_MS = 400
const STEP_DEG = 2            // servo speed: degrees per step
const STEP_MS = 12            // servo speed: ms per step
// --------------------------------------------------------------

// States
const IDLE = 0        // cover closed, no visitor           (screen: asleep)
const WAIT_PLACE = 1  // cover open, waiting for the phone  (screen: square)
const READY = 2       // phone inside, cover closed         (screen: happy)
const PLAYING = 3     // cover open, scene playing          (screen: diamond)

let state: number = IDLE
let angle: number = CLOSED_ANGLE
let closeAt: number = 0          // time to close the cover (0 = nothing planned)
let afterClose: number = IDLE    // state after that planned close
let openedAt: number = 0
let lastMsg = ""
let lastMsgAt: number = 0
let shown: number = -1
let wasPressed = false
let lastPressAt: number = 0

radio.setGroup(GROUP)
radio.setTransmitPower(7)
if (PRESSED == 0) {
    pins.setPull(DigitalPin.P1, PinPullMode.PullUp)
} else {
    pins.setPull(DigitalPin.P1, PinPullMode.PullNone)
}
// angle in the code -> angle sent to the servo (reversed if needed)
function servoOut(a: number) {
    pins.servoWritePin(AnalogPin.P2, REVERSED ? 180 - a : a)
}

servoOut(CLOSED_ANGLE)
basic.showIcon(IconNames.Yes)
basic.pause(500)

function send(cmd: string) {
    // every message is sent twice; receivers ignore the copy
    radio.sendString("book:" + cmd)
    basic.pause(30)
    radio.sendString("book:" + cmd)
}

// Moves the cover. When it is done it reports OPENED / CLOSED by radio:
// the phone starts the scene only after OPENED, so the video waits for the cover.
function moveTo(target: number) {
    while (angle != target) {
        if (Math.abs(target - angle) <= STEP_DEG) {
            angle = target
        } else if (target > angle) {
            angle += STEP_DEG
        } else {
            angle -= STEP_DEG
        }
        servoOut(angle)
        basic.pause(STEP_MS)
    }
    send(angle == CLOSED_ANGLE ? "CLOSED" : "OPENED")
}

// The wall button: works only with the phone inside and the cover closed
function wallButton() {
    if (state == READY && closeAt == 0) {
        state = PLAYING
        showState()
        send("PRESS")            // the phone gets ready for the scene
        moveTo(OPEN_ANGLE)       // ...and starts it when OPENED arrives
    }
}

function handle(cmd: string) {
    if (cmd == "OPEN") {
        // a visitor scanned the QR
        if (state == IDLE) {
            closeAt = 0
            moveTo(OPEN_ANGLE)
            openedAt = control.millis()
            state = WAIT_PLACE
        }
    } else if (cmd == "PLACED") {
        // "my phone is in place" -> close after a short delay
        if (state == WAIT_PLACE && closeAt == 0) {
            closeAt = control.millis() + PLACE_DELAY_MS
            afterClose = READY
        }
    } else if (cmd == "CLOSE") {
        // "next scene" -> close and wait for the button
        if (state == PLAYING && closeAt == 0) {
            closeAt = control.millis() + NEXT_DELAY_MS
            afterClose = READY
        }
    } else if (cmd == "LEFT") {
        // visitor took the phone / left the page -> close after a delay, reset
        state = IDLE
        if (angle != CLOSED_ANGLE) {
            closeAt = control.millis() + LEAVE_DELAY_MS
            afterClose = IDLE
        } else {
            closeAt = 0
        }
    }
}

radio.onReceivedString(function (msg: string) {
    if (msg.indexOf("book:") != 0) return                       // other projects
    const now = control.millis()
    if (msg == lastMsg && now - lastMsgAt < 600) return           // the copy
    lastMsg = msg
    lastMsgAt = now
    handle(msg.substr(5))
})

// Manual test / calibration: A = open, B = close (does not change the state)
input.onButtonPressed(Button.A, function () { moveTo(OPEN_ANGLE) })
input.onButtonPressed(Button.B, function () { moveTo(CLOSED_ANGLE) })

function showState() {
    if (state == shown) return
    shown = state
    if (state == IDLE) basic.showIcon(IconNames.Asleep)
    else if (state == WAIT_PLACE) basic.showIcon(IconNames.Square)
    else if (state == READY) basic.showIcon(IconNames.Happy)
    else basic.showIcon(IconNames.Diamond)
}

basic.forever(function () {
    const now = control.millis()

    const pressed = pins.digitalReadPin(DigitalPin.P1) == PRESSED
    if (pressed && !wasPressed && now - lastPressAt > DEBOUNCE_MS) {
        lastPressAt = now
        wallButton()
    }
    wasPressed = pressed

    if (closeAt != 0 && now >= closeAt) {
        closeAt = 0
        moveTo(CLOSED_ANGLE)
        state = afterClose
    }
    if (state == WAIT_PLACE && closeAt == 0 && now - openedAt > OPEN_TIMEOUT_MS) {
        moveTo(CLOSED_ANGLE)
        state = IDLE
    }
    showState()
    basic.pause(20)
})
