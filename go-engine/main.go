//go:build js && wasm

package main

import (
	"encoding/json"
	"syscall/js"

	"bitcofre/go-engine/engine"
)

func runEngineJS(_ js.Value, args []js.Value) any {
	if len(args) < 1 {
		return `{"error":"input JSON missing"}`
	}
	raw := args[0].String()

	var input engine.EngineInput
	if err := json.Unmarshal([]byte(raw), &input); err != nil {
		errPayload, _ := json.Marshal(map[string]string{"error": err.Error()})
		return string(errPayload)
	}

	result := engine.RunBitcoinEngine(input)
	out, err := json.Marshal(result)
	if err != nil {
		errPayload, _ := json.Marshal(map[string]string{"error": err.Error()})
		return string(errPayload)
	}
	return string(out)
}

func main() {
	js.Global().Set("bitcofreRunEngine", js.FuncOf(runEngineJS))
	select {}
}
