<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class GedungRequest extends FormRequest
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
            'kode' => ['required', 'string', 'max:30', Rule::unique('gedung', 'kode')->ignore($id)],
            'jurusan_id' => ['nullable', 'integer', 'exists:jurusan,id'],
        ];
    }
}
