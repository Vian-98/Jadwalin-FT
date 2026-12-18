<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class JurusanRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $id = $this->route('id');

        return [
            'nama' => ['required', 'string', 'max:255', Rule::unique('jurusan', 'nama')->ignore($id)],
            'nama_singkat' => ['required', 'string', 'max:255'],
            'kode' => ['required', 'string', 'max:20', Rule::unique('jurusan', 'kode')->ignore($id)],
            'gedung_utama' => ['nullable', 'string', 'max:255'],
        ];
    }
}
