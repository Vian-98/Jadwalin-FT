<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreUserRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')],
            'prodi_id' => ['required', 'integer', 'exists:prodi,id'],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($v) {
            $prodi = \App\Models\Prodi::find($this->input('prodi_id'));
            if ($prodi && ! $prodi->is_war_eligible) {
                $v->errors()->add('prodi_id', 'Program studi ini tidak mengikuti war dan tidak dapat memiliki akun Staff Prodi.');
            }
            if ($prodi && \App\Models\User::where('prodi_id', $prodi->id)->where('is_active', true)->exists()) {
                $v->errors()->add('prodi_id', 'Prodi ini sudah memiliki akun Staff Prodi aktif. Nonaktifkan akun lama terlebih dahulu.');
            }
        });
    }
}
