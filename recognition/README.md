# Browser reader

The reader downloads the following redistributable assets only after the user selects a suitable photo. It runs two recognition passes on each line with a single WebAssembly thread. No image or transcript is submitted to an API.

- `english.onnx` is the unmodified [PaddlePaddle en_PP-OCRv5_mobile_rec_onnx model](https://huggingface.co/PaddlePaddle/en_PP-OCRv5_mobile_rec_onnx/tree/3fafbc3b5dcf93dd72add9f48368be8a3a2cd33b), distributed under [Apache 2.0](LICENSE-model.txt). The character order comes from the corresponding inference.yml. Model SHA-256 is `b5f833dfc5d0eb71da397b4efa06ebeee9b431b690a47d6af40d77d8eabc557f`.
- `ort.wasm.min.mjs`, `ort-wasm-simd-threaded.mjs` and `ort-wasm-simd-threaded.wasm` are from [onnxruntime-web 1.22.0](https://www.npmjs.com/package/onnxruntime-web/v/1.22.0), distributed under the [MIT license](LICENSE-ort.txt). See [third-party notices](ThirdPartyNotices.txt).

The server must serve .mjs files as JavaScript and .wasm as application/wasm. The model expects input shaped [1, 3, 48, width], with three identical greyscale channels scaled to [-1, 1]. The model is an English text recogniser. Confidence and character locations are approximate, especially for connected writing.
