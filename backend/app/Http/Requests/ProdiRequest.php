<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ProdiRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $id = $this->route('id');

        return [
            'nama' => ['required', 'string', 'max:255'],
            'jenjang' => ['required', Rule::in(['D3', 'D4', 'S1', 'S2', 'S3', 'Profesi'])],
            'kode' => ['required', 'string', 'max:30', Rule::unique('prodi', 'kode')->ignore($id)],
            'jurusan_id' => ['nullable', 'integer', 'exists:jurusan,id'],
            'is_war_eligible' => ['sometimes', 'boolean'],
        ];
    }
}
