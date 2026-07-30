import { PlayerInput } from "../PlayerInput"
import { InputResponse } from "@/common/inputs/InputResponse"

export interface IBotController {
    produceResponse(input: PlayerInput): InputResponse;
}