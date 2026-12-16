// =============================================================
//  book-gateway.ts  —  micro:bit B, the gateway next to the laptop
//  Plugged into the laptop by USB (gateway/index.html, Chrome/Edge).
//  Nothing is wired to it: it only passes messages between USB and radio.
//  Paste into a NEW, EMPTY MakeCode project, JavaScript mode.
//  Don't pair MakeCode to this micro:bit ("Connect device"): it steals the USB messages.
// =============================================================

// ---- settings you may change --------------------------------
const GROUP = 77          // radio group (same on both micro:bits)
const HEARTBEAT_MS = 2000
// --------------------------------------------------------------

// A line of spaces after every message pushes it through the USB chip at once
// (otherwise short messages wait for a full 64-byte packet).
const PAD = "                                                              "

let lastRadio = ""
let lastRadioAt: number = 0
let lastBeat: number = 0

radio.setGroup(GROUP)
radio.setTransmitPower(7)
serial.redirectToUSB()
basic.showIcon(IconNames.Yes)
basic.pause(500)
basic.clearScreen()

function toLaptop(line: string) {
    serial.writeLine(line)
    serial.writeLine(PAD)
}

function blink(x: number, y: number) {
    led.plot(x, y)
    basic.pause(60)
    led.unplot(x, y)
}

function radioTwice(msg: string) {
    radio.sendString(msg)
    basic.pause(30)
    radio.sendString(msg)
}

// ---- laptop -> radio ------------------------------------------
serial.onDataReceived(serial.delimiters(Delimiters.NewLine), function () {
    const line = serial.readUntil(serial.delimiters(Delimiters.NewLine)).trim()
    if (line == "HELLO") {
        toLaptop("gateway:ALIVE")
    } else if (line.indexOf("book:") == 0 && line.length <= 19) {
        radioTwice(line)                 // OPEN / PLACED / CLOSE / LEFT -> tile micro:bit
        blink(4, 4)                      // bottom-right: laptop sent something
    }
})

// ---- radio -> laptop ------------------------------------------
radio.onReceivedString(function (msg: string) {
    const now = control.millis()
    if (msg == lastRadio && now - lastRadioAt < 600) return   // the copy
    lastRadio = msg
    lastRadioAt = now
    if (msg.indexOf(":") > 0 && msg.length <= 19) {
        toLaptop(msg)                    // book:PRESS / book:OPENED / book:CLOSED
        blink(0, 4)                      // bottom-left: radio message passed on
    }
})

// ---- heartbeat ------------------------------------------------
basic.forever(function () {
    const now = control.millis()
    if (now - lastBeat > HEARTBEAT_MS) {  // top-right dot: heartbeat
        lastBeat = now
        toLaptop("gateway:ALIVE")
        led.toggle(4, 0)
    }
    basic.pause(50)
})
